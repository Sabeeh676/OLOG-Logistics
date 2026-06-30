/**
 * Removes demo/seed fixtures from the connected database.
 * Use when converting a polluted DB before production pilot — prefer a fresh DB when possible.
 *
 *   npx tsx scripts/purge-demo-data.ts
 *   npx tsx scripts/run-with-env.ts .env.pilot npx tsx scripts/purge-demo-data.ts
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { resolvePgConnectionString } from "../src/lib/database/connection-url";
import {
  DEMO_TENANT_NAMES,
  DEMO_TENANT_SLUGS,
  DEMO_USER_EMAILS,
} from "../src/lib/tenant/demo-fixtures";

const pool = new Pool({ connectionString: resolvePgConnectionString() });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main(): Promise<void> {
  if (process.env.IS_PRODUCTION === "true") {
    console.info("IS_PRODUCTION=true — purge will only remove known demo fixtures.");
  }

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
    await prisma.tenant.delete({ where: { id: tenant.id } });
    console.info(`Removed demo tenant: ${tenant.name} (${tenant.slug})`);
  }

  const demoUsers = await prisma.user.findMany({
    where: {
      email: { in: [...DEMO_USER_EMAILS], mode: "insensitive" },
    },
    select: { id: true, email: true, tenantId: true },
  });

  for (const user of demoUsers) {
    await prisma.user.delete({ where: { id: user.id } });
    console.info(`Removed demo user: ${user.email}`);
  }

  if (demoTenants.length === 0 && demoUsers.length === 0) {
    console.info("No demo fixtures found — database is already clean.");
  } else {
    console.info("Demo purge complete. Run npm run pilot:verify to confirm.");
  }
}

main()
  .catch((error) => {
    console.error("Purge failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
