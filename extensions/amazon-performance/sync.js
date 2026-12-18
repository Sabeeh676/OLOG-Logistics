export class ExpiredSignInError extends Error {
  constructor() {
    super("The plugin sign-in expired. Sign in again in this popup.");
    this.name = "ExpiredSignInError";
    this.expiredSignIn = true;
  }
}

export function unwrap(body) {
  if (body && typeof body === "object" && body.data) {
    return body.data;
  }
  return body;
}

function authHeaders(stored, json) {
  return {
    Accept: "application/json",
    Authorization: `Bearer ${stored.token}`,
    "x-tenant-id": stored.tenantId,
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

async function readError(response) {
  try {
    const body = unwrap(await response.json()) || {};
    const message = body.error || body.message || "Import failed.";
    if (response.status === 401 || /authentication required|session expired/i.test(message)) {
      throw new ExpiredSignInError();
    }
    throw new Error(message);
  } catch (error) {
    if (error instanceof ExpiredSignInError || error instanceof Error && error.message !== "Unexpected end of JSON input") {
      throw error;
    }
    throw new Error("Import failed.");
  }
}

export async function postAmazonPage(stored, payload) {
  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports`, {
    method: "POST",
    headers: authHeaders(stored, true),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || body.label || "Imported.";
}

export async function postDvicFile(stored, fileName, bytes) {
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const form = new FormData();
  form.set("file", blob, fileName);
  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports/dvic-file`, {
    method: "POST",
    headers: authHeaders(stored, false),
    body: form,
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || "Imported the inspection file.";
}

export async function fingerprint(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((part) => part.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 20);
}
