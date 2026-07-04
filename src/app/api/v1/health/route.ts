import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { env } from "@/lib/env";

export async function GET() {
  return jsonOk({
    service: env.app.name,
    status: "healthy",
    timestamp: new Date().toISOString(),
    version: "phase-1",
    commit: process.env.COMMIT_REF?.trim() || null,
  });
}

export async function POST() {
  try {
    return jsonOk({ status: "ready" });
  } catch (error) {
    return handleApiError(error);
  }
}
