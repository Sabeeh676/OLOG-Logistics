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

export async function apiClient<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);

  if (!headers.has("Content-Type") && options.body) {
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
  });

  const body = (await response.json()) as ApiSuccess<T> | ApiFailure;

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
      "error" in failure ? failure.error : "Request failed",
      response.status,
      mergedDetails
    );
  }

  return (body as ApiSuccess<T>).data;
}
