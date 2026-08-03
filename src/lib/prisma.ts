import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import {
  resolvePgConnectionString,
  resolvePgPoolMax,
} from "@/lib/database/connection-url";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pgPool: Pool | undefined;
  /** Bump when Prisma schema changes so dev HMR recreates the singleton. */
  prismaSchemaRevision?: number;
};

/** Increment when the Prisma schema changes (new models/fields/enums). */
const PRISMA_CLIENT_SCHEMA_REVISION = 42;

const PRISMA_OPERATION_TIMEOUT_MS = 15_000;

function createPgPool(): Pool {
  return new Pool({
    connectionString: resolvePgConnectionString(),
    max: resolvePgPoolMax(),
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  });
}

function createPrismaClient(pool: Pool): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg(pool),
    log:
      process.env.NODE_ENV === "development"
        ? ["error", "warn"]
        : ["error"],
  });
}

/**
 * Dev HMR can keep a Prisma singleton from before schema/client regeneration.
 * When stale, orphan the old client/pool and create a new pair.
 * Never call pool.end() during requests — that causes "Cannot use a pool after end".
 */
function timesheetModelSupportsPayrollFields(client: PrismaClient): boolean {
  const runtime = (
    client as unknown as {
      _runtimeDataModel?: {
        models?: Record<string, { fields?: { name: string }[] }>;
      };
    }
  )._runtimeDataModel;

  const fields = runtime?.models?.Timesheet?.fields ?? [];
  return (
    fields.some((field) => field.name === "doubleTimeHours") &&
    fields.some((field) => field.name === "exportedAt")
  );
}

function tenantSettingSupportsOnboardingGate(client: PrismaClient): boolean {
  const runtime = (
    client as unknown as {
      _runtimeDataModel?: {
        models?: Record<string, { fields?: { name: string }[] }>;
      };
    }
  )._runtimeDataModel;

  const fields = runtime?.models?.TenantSetting?.fields ?? [];
  return fields.some((field) => field.name === "requireOnboardingComplete");
}

function tenantSettingSupportsSchedulePublish(client: PrismaClient): boolean {
  const runtime = (
    client as unknown as {
      _runtimeDataModel?: {
        models?: Record<string, { fields?: { name: string }[] }>;
      };
    }
  )._runtimeDataModel;

  const fields = runtime?.models?.TenantSetting?.fields ?? [];
  return fields.some((field) => field.name === "requireSchedulePublish");
}

function shiftSupportsPublishFields(client: PrismaClient): boolean {
  const runtime = (
    client as unknown as {
      _runtimeDataModel?: {
        models?: Record<string, { fields?: { name: string }[] }>;
      };
    }
  )._runtimeDataModel;

  const fields = runtime?.models?.Shift?.fields ?? [];
  return fields.some((field) => field.name === "publishedAt");
}

function employeeDocumentSupportsExpiryAlerts(client: PrismaClient): boolean {
  const runtime = (
    client as unknown as {
      _runtimeDataModel?: {
        models?: Record<string, { fields?: { name: string }[] }>;
      };
    }
  )._runtimeDataModel;

  const fields = runtime?.models?.EmployeeDocument?.fields ?? [];
  return fields.some((field) => field.name === "expiryAlerts");
}

function employeeSupportsJobRole(client: PrismaClient): boolean {
  const runtime = (
    client as unknown as {
      _runtimeDataModel?: {
        models?: Record<string, { fields?: { name: string }[] }>;
      };
    }
  )._runtimeDataModel;

  const fields = runtime?.models?.Employee?.fields ?? [];
  return fields.some((field) => field.name === "jobRole");
}

function employeeShiftSupportsWorkStatus(client: PrismaClient): boolean {
  const runtime = (
    client as unknown as {
      _runtimeDataModel?: {
        models?: Record<string, { fields?: { name: string }[] }>;
      };
    }
  )._runtimeDataModel;

  const fields = runtime?.models?.Shift?.fields ?? [];
  return fields.some((field) => field.name === "employeeWorkStatus");
}

function routeSupportsWorkStatus(client: PrismaClient): boolean {
  const runtime = (
    client as unknown as {
      _runtimeDataModel?: {
        models?: Record<string, { fields?: { name: string }[] }>;
      };
    }
  )._runtimeDataModel;

  const fields = runtime?.models?.Route?.fields ?? [];
  return fields.some((field) => field.name === "employeeWorkStatus");
}

function securityProfileModelsReady(client: PrismaClient): boolean {
  return "securityProfile" in client && "userWorkforceRole" in client;
}

function tenantSettingSupportsEnabledModules(client: PrismaClient): boolean {
  const runtime = (
    client as unknown as {
      _runtimeDataModel?: {
        models?: Record<string, { fields?: { name: string }[] }>;
      };
    }
  )._runtimeDataModel;

  const fields = runtime?.models?.TenantSetting?.fields ?? [];
  return fields.some((field) => field.name === "enabledModules");
}

function isStalePrismaClient(client: PrismaClient): boolean {
  return (
    !("userInvitation" in client) ||
    !("timePunch" in client) ||
    !("employeeWorkSchedule" in client) ||
    !("timesheet" in client) ||
    !("timesheetEntry" in client) ||
    !("leaveRequest" in client) ||
    !("auditLog" in client) ||
    !("notification" in client) ||
    !("notificationReadReceipt" in client) ||
    !("tenantSetting" in client) ||
    !("timecardCorrection" in client) ||
    !("leaveBalance" in client) ||
    !("mobilePushToken" in client) ||
    !("task" in client) ||
    !("taskPhoto" in client) ||
    !("mfaBackupCode" in client) ||
    !("onboardingRequirement" in client) ||
    !("employeeDocument" in client) ||
    !("employeeOnboardingItem" in client) ||
    !("employeeDocumentBlob" in client) ||
    !("companySop" in client) ||
    !("rosterWeek" in client) ||
    !("rosterAssignment" in client) ||
    !securityProfileModelsReady(client) ||
    !employeeShiftSupportsWorkStatus(client) ||
    !routeSupportsWorkStatus(client) ||
    !("schedulingComplianceAcknowledgment" in client) ||
    !employeeDocumentSupportsExpiryAlerts(client) ||
    !employeeSupportsJobRole(client) ||
    !timesheetModelSupportsPayrollFields(client) ||
    !tenantSettingSupportsOnboardingGate(client) ||
    !tenantSettingSupportsSchedulePublish(client) ||
    !tenantSettingSupportsEnabledModules(client) ||
    !shiftSupportsPublishFields(client)
  );
}

function recreatePrismaClient(): PrismaClient {
  const previous = globalForPrisma.prisma;
  const previousPool = globalForPrisma.pgPool;

  if (previous) {
    void previous.$disconnect().catch(() => undefined);
  }

  // Close the replaced pool after in-flight queries can finish (prevents connection leaks).
  if (previousPool) {
    setTimeout(() => {
      void previousPool.end().catch(() => undefined);
    }, 2_000);
  }

  const pool = createPgPool();
  const client = createPrismaClient(pool);

  globalForPrisma.pgPool = pool;
  globalForPrisma.prisma = client;
  globalForPrisma.prismaSchemaRevision = PRISMA_CLIENT_SCHEMA_REVISION;

  void import("@/lib/db/ensure-security-profiles-schema").then((mod) => {
    mod.resetSecurityProfilesSchemaCache();
  });
  void import("@/lib/db/ensure-tenant-modules-schema").then((mod) => {
    mod.resetTenantModulesSchemaCache();
  });
  void import("@/lib/db/ensure-roster-schema").then((mod) => {
    mod.resetRosterSchemaCache();
  });
  void import("@/lib/db/ensure-vehicle-schema").then((mod) => {
    mod.resetVehicleSchemaCache();
  });
  void import("@/lib/db/ensure-hr-documents-schema").then((mod) => {
    mod.resetHrDocumentsSchemaCache();
  });

  return client;
}

function getPrismaClient(): PrismaClient {
  const cached = globalForPrisma.prisma;
  const revisionMatches =
    globalForPrisma.prismaSchemaRevision === PRISMA_CLIENT_SCHEMA_REVISION;

  if (cached && revisionMatches && !isStalePrismaClient(cached)) {
    return cached;
  }

  const client = recreatePrismaClient();
  globalForPrisma.prismaSchemaRevision = PRISMA_CLIENT_SCHEMA_REVISION;
  return client;
}

function isPrismaClientValidationError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name: string }).name === "PrismaClientValidationError"
  );
}

function isRetriablePrismaError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  if ("code" in error) {
    const code = String((error as { code: unknown }).code);
    if (code === "P1017" || code === "P1001" || code === "P1000" || code === "P2022") {
      return true;
    }
  }

  const message =
    "message" in error ? String((error as { message: unknown }).message) : "";

  if (isPrismaClientValidationError(error)) {
    return (
      message.includes("Unknown argument") ||
      message.includes("Unknown field") ||
      message.includes("Invalid value for argument")
    );
  }

  return (
    message.includes("Authentication failed against the database server") ||
    message.includes("Server has closed the connection") ||
    message.includes("Connection terminated unexpectedly") ||
    message.includes("Connection terminated") ||
    message.includes("ECONNRESET") ||
    message.includes("ECONNREFUSED") ||
    message.includes("Cannot use a pool after calling end on the pool") ||
    message.includes("bind message supplies") ||
    message.includes("prepared statement") ||
    message.includes("Prisma operation timed out") ||
    message.includes("statement timeout") ||
    message.includes("timeout exceeded")
  );
}

async function runWithTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      operation(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Prisma operation timed out")),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Retry once by recreating the Prisma client after transient DB errors or timeouts. */
export async function withPrismaRetry<T>(
  operation: () => Promise<T>,
  options?: { timeoutMs?: number }
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? PRISMA_OPERATION_TIMEOUT_MS;

  try {
    return await runWithTimeout(operation, timeoutMs);
  } catch (error) {
    if (!isRetriablePrismaError(error)) {
      throw error;
    }

    recreatePrismaClient();
    return await runWithTimeout(operation, timeoutMs);
  }
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    const value = client[prop as keyof PrismaClient];

    if (typeof value === "function") {
      return (value as (...args: unknown[]) => unknown).bind(client);
    }

    return value;
  },
});
