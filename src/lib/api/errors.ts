import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function handleApiError(error: unknown): Response {
  if (error instanceof ZodError) {
    const message = error.issues.map((issue) => issue.message).join("; ");
    return Response.json({ error: message || "Invalid request body." }, { status: 400 });
  }

  if (error instanceof ApiError) {
    const details =
      error.details && typeof error.details === "object" && error.details !== null
        ? (error.details as Record<string, unknown>)
        : undefined;
    const code =
      details && typeof details.code === "string" ? details.code : undefined;
    const retryAfter =
      details && typeof details.retryAfter === "number"
        ? Math.max(1, Math.ceil(details.retryAfter))
        : undefined;

    const headers =
      error.status === 429 && retryAfter
        ? { "Retry-After": String(retryAfter) }
        : undefined;

    return Response.json(
      { error: error.message, code, details: error.details },
      { status: error.status, headers }
    );
  }

  if (error instanceof Error && error.message === "Prisma operation timed out") {
    return Response.json(
      {
        error:
          "Database request timed out. Please retry — the connection pool is recovering.",
      },
      { status: 503 }
    );
  }

  if (
    error instanceof Error &&
    error.message.includes("Cannot use a pool after calling end on the pool")
  ) {
    return Response.json(
      {
        error: "Database connection reset. Please refresh the page and try again.",
      },
      { status: 503 }
    );
  }

  if (isPrismaValidationError(error)) {
    const detail =
      error instanceof Error ? error.message : "Unknown Prisma validation error";
    const isDev = process.env.NODE_ENV === "development";
    const staleClient =
      detail.includes("Unknown argument") || detail.includes("Unknown field");

    return Response.json(
      {
        error: staleClient
          ? isDev
            ? `Database client is out of date (${detail}). Restart the dev server or retry the request.`
            : "Database client is out of date. Please retry in a moment."
          : isDev
            ? `Database request failed: ${detail}`
            : "Database request failed.",
      },
      { status: staleClient ? 503 : 400 }
    );
  }

  if (isPrismaKnownError(error)) {
    return Response.json(
      { error: prismaErrorMessage(error) },
      { status: prismaErrorStatus(error) }
    );
  }

  if (isPrismaValidationError(error)) {
    const detail =
      error instanceof Error ? error.message : "Unknown Prisma validation error";
    console.error("[API Error] Prisma validation:", detail);
    const isDev = process.env.NODE_ENV === "development";
    return Response.json(
      {
        error: isDev
          ? `Database request failed: ${detail}`
          : "Database schema is out of date. Run npm run db:push and restart the dev server.",
      },
      { status: 503 }
    );
  }

  if (error instanceof Error && error.message) {
    const code =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof (error as { code: unknown }).code === "string"
        ? (error as { code: string }).code
        : null;

    if (
      error.message.includes("Cannot read properties of undefined") ||
      error.message.includes("is not a function")
    ) {
      return Response.json(
        {
          error:
            "Database client is out of date. Restart the dev server, then retry.",
        },
        { status: 503 }
      );
    }

    if (code === "EROFS" || code === "EACCES" || code === "ENOENT") {
      return Response.json(
        {
          error:
            "Document storage is not writable on this host. Redeploy with database-backed storage enabled.",
        },
        { status: 503 }
      );
    }
  }

  console.error("[API Error]", error);
  return Response.json({ error: "Internal server error" }, { status: 500 });
}

type PrismaKnownError = {
  code: string;
  meta?: Record<string, unknown>;
};

function isPrismaValidationError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name: string }).name === "PrismaClientValidationError"
  );
}

function isPrismaKnownError(error: unknown): error is PrismaKnownError {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name: string }).name === "PrismaClientKnownRequestError" &&
    "code" in error &&
    typeof (error as PrismaKnownError).code === "string"
  );
}

function prismaErrorMessage(error: PrismaKnownError): string {
  const isDev = process.env.NODE_ENV === "development";
  const detail =
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
      ? (error as { message: string }).message
      : null;

  switch (error.code) {
    case "P2002":
      return "A record with these unique values already exists for this company.";
    case "P2003":
      return "Company tenant is not configured. Please contact support or retry after workspace setup.";
    case "P2025":
      return "Record not found.";
    default:
      if (isDev && detail) {
        return `Database operation failed: ${detail}`;
      }
      return "Database operation failed.";
  }
}

function prismaErrorStatus(error: PrismaKnownError): number {
  switch (error.code) {
    case "P2002":
      return 409;
    case "P2003":
      return 400;
    case "P2025":
      return 404;
    default:
      return 500;
  }
}
