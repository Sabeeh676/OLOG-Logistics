import { CSRF_COOKIE, CSRF_HEADER } from "@/lib/auth/constants";

type ApiSuccess<T> = { success: true; data: T };
type ApiFailure = { error: string; details?: unknown; code?: string };

export class ApiClientError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: unknown
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

function readCsrfTokenFromDocument(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${CSRF_COOKIE}=([^;]*)`)
  );
  return match ? decodeURIComponent(match[1]) : null;
}

export function getMutationHeaders(
  extra?: HeadersInit
): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  const csrfToken = readCsrfTokenFromDocument();
  if (csrfToken) {
    headers[CSRF_HEADER] = csrfToken;
  }

  if (extra) {
    const extraHeaders = new Headers(extra);
    extraHeaders.forEach((value, key) => {
      headers[key] = value;
    });
  }

  return headers;
}

function parseApiBody(text: string, status: number): ApiSuccess<unknown> | ApiFailure {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new ApiClientError("Empty response from server.", status);
  }

  try {
    return JSON.parse(trimmed) as ApiSuccess<unknown> | ApiFailure;
  } catch {
    const looksLikeHtml =
      trimmed.startsWith("<") ||
      trimmed.toLowerCase().includes("<!doctype") ||
      trimmed.toLowerCase().includes("<html");

    throw new ApiClientError(
      looksLikeHtml
        ? status === 401 || status === 302 || status === 303 || status === 307
          ? "Session expired. Please sign in again."
          : "Server returned a web page instead of data. Please refresh and try again."
        : "Invalid response from server. Please refresh and try again.",
      status || 502
    );
  }
}

export async function apiClient<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);

  if (!headers.has("Content-Type") && options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrfToken = readCsrfTokenFromDocument();
    if (csrfToken) {
      headers.set(CSRF_HEADER, csrfToken);
    }
  }

  const response = await fetch(path, {
    ...options,
    credentials: "include",
    headers,
    // Avoid following HTML login redirects for API calls.
    redirect: "manual",
  });

  if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
    throw new ApiClientError(
      "Session expired. Please sign in again.",
      response.status === 0 ? 401 : response.status
    );
  }

  const text = await response.text();
  const body = parseApiBody(text, response.status);

  if (!response.ok) {
    const failure = body as ApiFailure;
    const mergedDetails =
      typeof failure.details === "object" && failure.details !== null
        ? {
            ...(failure.details as Record<string, unknown>),
            ...(failure.code ? { code: failure.code } : {}),
          }
        : failure.code
          ? { code: failure.code }
          : failure.details;

    throw new ApiClientError(
      "error" in failure && typeof failure.error === "string"
        ? failure.error
        : "Request failed",
      response.status,
      mergedDetails
    );
  }

  if (!("success" in body) || body.success !== true || !("data" in body)) {
    throw new ApiClientError("Unexpected API response shape.", response.status);
  }

  return (body as ApiSuccess<T>).data;
}
