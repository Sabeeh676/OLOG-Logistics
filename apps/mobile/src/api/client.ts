import { API_URL } from "@/config";
import type { ApiErrorBody } from "@/types/api";

export const MOBILE_CLIENT_HEADER = "x-olog-client";
export const MOBILE_CLIENT_VALUE = "mobile";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public details?: unknown
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

type ApiSuccess<T> = {
  success: true;
  data: T;
};

type RequestOptions = {
  method?: string;
  token?: string;
  tenantId?: string;
  body?: unknown;
};

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    [MOBILE_CLIENT_HEADER]: MOBILE_CLIENT_VALUE,
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  if (options.tenantId) {
    headers["x-tenant-id"] = options.tenantId;
  }

  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let json: ApiSuccess<T> | ApiErrorBody;
  try {
    json = (await response.json()) as ApiSuccess<T> | ApiErrorBody;
  } catch {
    throw new Error(
      response.ok
        ? "Invalid response from server."
        : `Request failed (${response.status}).`
    );
  }

  if (!response.ok) {
    const errorBody = json as ApiErrorBody;
    throw new ApiRequestError(
      errorBody.error ?? "Request failed",
      response.status,
      errorBody.code,
      errorBody.details
    );
  }

  return (json as ApiSuccess<T>).data;
}
