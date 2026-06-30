import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { resolvePgConnectionString } from "../src/lib/database/connection-url";
import { isProductionDeploy } from "../src/lib/env/production";
import { createUserInvitation } from "../src/lib/users/invitations";
import { sendTenantAdminOnboardingEmail } from "../src/lib/users/onboarding-email";
import { assertProductionDatabaseClean } from "../src/lib/database/verify-production-clean";

const PLATFORM_TENANT_SLUG = "olog-platform";
const PLATFORM_TENANT_NAME = "OLOG Platform";

const pool = new Pool({ connectionString: resolvePgConnectionString() });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

function requiredEnv(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

async function main() {
  if (!isProductionDeploy()) {
    console.error(
      "db:bootstrap-admin is intended for production deployments (IS_PRODUCTION=true or NODE_ENV=production). Use npm run db:seed for local demo data."
    );
    process.exit(1);
  }

  const email = requiredEnv("BOOTSTRAP_SYSTEM_ADMIN_EMAIL").toLowerCase();
  const firstName = requiredEnv("BOOTSTRAP_SYSTEM_ADMIN_FIRST_NAME");
  const lastName = requiredEnv("BOOTSTRAP_SYSTEM_ADMIN_LAST_NAME");

  await assertProductionDatabaseClean();

  const existingUser = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, role: true },
  });

  if (existingUser?.role === "SYSTEM_ADMIN") {
    console.log(`System administrator already exists for ${email}.`);
    return;
  }

  if (existingUser) {
    throw new Error(
      `An account already exists for ${email} with role ${existingUser.role}.`
    );
  }

  const platformTenant = await prisma.tenant.upsert({
    where: { slug: PLATFORM_TENANT_SLUG },
    create: {
      name: PLATFORM_TENANT_NAME,
      slug: PLATFORM_TENANT_SLUG,
      isActive: true,
    },
    update: {
      name: PLATFORM_TENANT_NAME,
      isActive: true,
    },
  });

  await prisma.tenantSetting.upsert({
    where: { tenantId: platformTenant.id },
    create: {
      tenantId: platformTenant.id,
      clockInRadius: 150,
      allowMobileClockIn: true,
      blockOutOfBounds: false,
    },
    update: {},
  });

  const user = await prisma.user.create({
    data: {
      tenantId: platformTenant.id,
      email,
      role: "SYSTEM_ADMIN",
      passwordHash: null,
      isActive: true,
    },
  });

  const invite = await createUserInvitation(platformTenant.id, user.id);

  sendTenantAdminOnboardingEmail({
    to: email,
    tenantName: PLATFORM_TENANT_NAME,
    adminName: `${firstName} ${lastName}`.trim(),
    activationUrl: invite.activationUrl,
    expiresAt: invite.expiresAt,
  });

  console.log("Platform system administrator provisioned.");
  console.log("Activation URL:", invite.activationUrl);
}

main()
  .catch((error) => {
    console.error("Bootstrap failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
