import { isProductionDeploy } from "@/lib/env/production";
import { prisma } from "@/lib/prisma";
import {
  DEMO_TENANT_NAMES,
  DEMO_TENANT_SLUGS,
  DEMO_USER_EMAILS,
} from "@/lib/tenant/demo-fixtures";

/**
 * Returns human-readable errors when demo/seed fixtures are present in the database.
 * Intended for production cutover verification (empty DB or bootstrap-admin only).
 */
export async function collectProductionDatabaseErrors(): Promise<string[]> {
  if (!isProductionDeploy()) {
    return [];
  }

  const errors: string[] = [];

  const demoTenants = await prisma.tenant.findMany({
    where: {
      OR: [
        { slug: { in: [...DEMO_TENANT_SLUGS] } },
        { name: { in: [...DEMO_TENANT_NAMES] } },
      ],
    },
    select: { id: true, name: true, slug: true },
  });

  for (const tenant of demoTenants) {
    errors.push(
      `Demo tenant "${tenant.name}" (slug: ${tenant.slug}) must be removed before production cutover.`
    );
  }

  const demoUsers = await prisma.user.findMany({
    where: {
      email: {
        in: [...DEMO_USER_EMAILS],
        mode: "insensitive",
      },
    },
    select: { email: true, role: true },
  });

  for (const user of demoUsers) {
    errors.push(
      `Demo portal account ${user.email} (${user.role}) must be removed before production cutover.`
    );
  }

  return errors;
}

export async function assertProductionDatabaseClean(): Promise<void> {
  const errors = await collectProductionDatabaseErrors();
  if (errors.length === 0) {
    return;
  }

  throw new Error(
    [
      "OLOG Logistics production database verification failed:",
      ...errors.map((error) => `  - ${error}`),
      "",
      "Use a fresh PostgreSQL instance. Never run npm run db:seed in production.",
    ].join("\n")
  );
}
