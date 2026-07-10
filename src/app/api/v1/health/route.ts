import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { env } from "@/lib/env";
import { prisma, withPrismaRetry } from "@/lib/prisma";

type HealthPayload = {
  service: string;
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  version: string;
  commit: string | null;
  checks: {
    database: "up" | "down" | "skipped";
  };
};

async function checkDatabase(): Promise<"up" | "down"> {
  try {
    await withPrismaRetry(
      () => prisma.$queryRaw`SELECT 1`,
      { timeoutMs: 5_000 }
    );
    return "up";
  } catch {
    return "down";
  }
}

function buildPayload(
  database: HealthPayload["checks"]["database"]
): HealthPayload {
  const status =
    database === "down"
      ? "unhealthy"
      : database === "skipped"
        ? "healthy"
        : "healthy";

  return {
    service: env.app.name,
    status,
    timestamp: new Date().toISOString(),
    version: "phase-1",
    commit: process.env.COMMIT_REF?.trim() || null,
    checks: { database },
  };
}

/**
 * GET /api/v1/health
 * - Default: verifies Postgres with SELECT 1 (returns 503 if DB is down)
 * - ?live=1: process-only liveness (no DB) for uptime probes that should not hit Neon
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const liveOnly = searchParams.get("live") === "1";

    if (liveOnly) {
      return jsonOk(buildPayload("skipped"));
    }

    const database = await checkDatabase();
    const payload = buildPayload(database);

    if (database === "down") {
      return Response.json(
        { success: false, data: payload, error: "Database is unavailable." },
        { status: 503 }
      );
    }

    return jsonOk(payload);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  return GET(request);
}
