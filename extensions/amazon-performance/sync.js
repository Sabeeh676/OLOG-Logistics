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

function b64ToBlob(b64, mime) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime || "application/octet-stream" });
}

export async function postInvoiceRecon(stored, payload) {
  const form = new FormData();
  form.set("meta", JSON.stringify({
    sunday: payload.sunday,
    stationCode: payload.stationCode,
    weekLabel: payload.weekLabel,
    files: Object.fromEntries(
      Object.entries(payload.files || {}).map(([key, file]) => [
        key,
        {
          status: file.status,
          text: file.text,
          name: file.name,
          mime: file.mime,
          invoiceNumber: file.invoiceNumber,
        },
      ])
    ),
  }));

  for (const [slot, file] of Object.entries(payload.files || {})) {
    if (file?.status === "ok" && file.bytesB64 && file.name) {
      form.set(slot, b64ToBlob(file.bytesB64, file.mime), file.name);
    }
  }

  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports/invoice-recon`, {
    method: "POST",
    headers: authHeaders(stored, false),
    body: form,
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || "Invoice recon saved.";
}

export async function postFleetInvoices(stored, payload) {
  const form = new FormData();
  form.set(
    "meta",
    JSON.stringify({
      month: payload.month,
      stationCode: payload.stationCode,
      monthLabel: payload.monthLabel,
      files: Object.fromEntries(
        Object.entries(payload.files || {}).map(([key, file]) => [
          key,
          {
            status: file.status,
            text: file.text,
            name: file.name,
            mime: file.mime,
            invoiceNumber: file.invoiceNumber,
          },
        ])
      ),
    })
  );
  for (const [slot, file] of Object.entries(payload.files || {})) {
    if (file?.status === "ok" && file.bytesB64 && file.name) {
      form.set(slot, b64ToBlob(file.bytesB64, file.mime || "text/csv"), file.name);
    }
  }
  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports/fleet-invoices`, {
    method: "POST",
    headers: authHeaders(stored, false),
    body: form,
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || "Fleet invoices saved.";
}

export async function postAmazonFeeds(stored, payload) {
  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports/feeds`, {
    method: "POST",
    headers: authHeaders(stored, true),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || "Amazon feeds saved.";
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

export async function postDvicTimes(stored, items) {
  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports/dvic-times`, {
    method: "POST",
    headers: authHeaders(stored, true),
    body: JSON.stringify({ items }),
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || "Imported the van inspection times.";
}

export async function postPerformanceFile(stored, fileName, bytes, week) {
  const lower = String(fileName || "").toLowerCase();
  const type = lower.endsWith(".pdf")
    ? "application/pdf"
    : lower.endsWith(".xlsx")
      ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : "text/csv";
  const blob = new Blob([bytes], { type });
  const form = new FormData();
  form.set("file", blob, fileName || "performance.csv");
  if (week) form.set("week", week);
  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-performance/week-file`, {
    method: "POST",
    headers: authHeaders(stored, false),
    body: form,
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || "Imported the weekly performance file.";
}

export async function postFleetEfr(stored, week) {
  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports/fleet-efr`, {
    method: "POST",
    headers: authHeaders(stored, true),
    body: JSON.stringify(week),
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || "Imported the weekly fleet payment.";
}

export async function postItinerariesFile(stored, fileName, bytes) {
  const lower = String(fileName || "").toLowerCase();
  const type = lower.endsWith(".csv")
    ? "text/csv"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const blob = new Blob([bytes], { type });
  const form = new FormData();
  form.set("file", blob, fileName || "Itineraries_export.xlsx");
  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports/itineraries-file`, {
    method: "POST",
    headers: authHeaders(stored, false),
    body: form,
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || "Imported today's itineraries.";
}

export async function fetchTodayRouteCodes(stored) {
  try {
    const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports?kind=routes`, {
      headers: authHeaders(stored, true),
    });
    if (!response.ok) return [];
    const body = unwrap(await response.json());
    const imports = Array.isArray(body.imports) ? body.imports : [];
    const capture = imports.find((row) => row?.pageTitle === "Today routes");
    const items = Array.isArray(capture?.items) ? capture.items : [];
    const codes = items
      .map((item) => (typeof item?.detail === "string" ? item.detail.trim().toUpperCase() : ""))
      .filter(Boolean);
    return [...new Set(codes)];
  } catch {
    return [];
  }
}

export async function postRoutesFile(stored, fileName, bytes) {
  const lower = String(fileName || "").toLowerCase();
  const type = lower.endsWith(".csv")
    ? "text/csv"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const blob = new Blob([bytes], { type });
  const form = new FormData();
  form.set("file", blob, fileName || "Routes_export.xlsx");
  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports/routes-file`, {
    method: "POST",
    headers: authHeaders(stored, false),
    body: form,
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || "Imported today's routes.";
}

export async function postFleetFile(stored, fileName, bytes) {
  const lower = String(fileName || "").toLowerCase();
  const type = lower.endsWith(".csv")
    ? "text/csv"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const blob = new Blob([bytes], { type });
  const form = new FormData();
  form.set("file", blob, fileName || "VehiclesData.xlsx");
  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports/fleet-file`, {
    method: "POST",
    headers: authHeaders(stored, false),
    body: form,
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || "Imported the van roster.";
}

export async function postReportFile(stored, fileName, bytes) {
  const lower = String(fileName || "").toLowerCase();
  const type = lower.endsWith(".pdf")
    ? "application/pdf"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const blob = new Blob([bytes], { type });
  const form = new FormData();
  form.set("file", blob, fileName);
  const response = await fetch(`${stored.apiUrl}/api/v1/amazon-imports/report-file`, {
    method: "POST",
    headers: authHeaders(stored, false),
    body: form,
  });
  if (!response.ok) {
    await readError(response);
  }
  const body = unwrap(await response.json());
  return body.summary || "Imported the report file.";
}

export async function fingerprint(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((part) => part.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 20);
}
