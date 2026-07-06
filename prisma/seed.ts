import "dotenv/config";
import { isProductionDeploy } from "../src/lib/env/production";
import { DEMO_TENANT_SLUGS } from "../src/lib/tenant/demo-fixtures";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { resolvePgConnectionString } from "../src/lib/database/connection-url";
import { MOCK_TENANTS, MOCK_USERS } from "../src/lib/auth/constants";
import { hashPassword } from "../src/lib/auth/password";
import { allocateNextEmployeeCode } from "../src/lib/employees/codes";
import { provisionUserForEmployee } from "../src/lib/users/provision-user";

const pool = new Pool({ connectionString: resolvePgConnectionString() });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const DEFAULT_PASSWORD = "Olog@2026!";

async function main() {
  if (isProductionDeploy()) {
    console.error(
      "Refusing to run demo seed in production. Use /admin/tenants to provision companies and npm run db:bootstrap-admin for the platform system administrator."
    );
    process.exit(1);
  }

  const existingDemoTenant = await prisma.tenant.findFirst({
    where: { slug: { in: [...DEMO_TENANT_SLUGS] } },
    select: { slug: true },
  });
  if (existingDemoTenant && process.env.FORCE_DEMO_RESEED !== "true") {
    console.info(
      `Demo tenant "${existingDemoTenant.slug}" already exists. Set FORCE_DEMO_RESEED=true to re-seed.`
    );
  }

  const passwordHash = await hashPassword(DEFAULT_PASSWORD);

  for (const tenant of MOCK_TENANTS) {
    await prisma.tenant.upsert({
      where: { id: tenant.id },
      create: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        isActive: true,
      },
      update: {
        name: tenant.name,
        slug: tenant.slug,
      },
    });
    console.log(`Seeded tenant: ${tenant.name}`);
  }

  for (const mock of MOCK_USERS) {
    const email = mock.email.toLowerCase();
    const tenantId = mock.tenantId ?? MOCK_TENANTS[0].id;

    const user = await prisma.user.upsert({
      where: {
        tenantId_email: { tenantId, email },
      },
      create: {
        id: mock.id,
        tenantId,
        email,
        role: mock.role,
        passwordHash,
        isActive: true,
      },
      update: {
        role: mock.role,
        passwordHash,
        isActive: true,
      },
    });

    console.log(`Seeded user: ${user.email} (${user.role})`);

    if (mock.tenantId && mock.role !== "SYSTEM_ADMIN") {
      const [firstName, ...rest] = mock.name.split(" ");
      const lastName = rest.join(" ") || firstName;

      const employee = await prisma.employee.upsert({
        where: {
          tenantId_email: { tenantId: mock.tenantId, email },
        },
        create: {
          tenantId: mock.tenantId,
          userId: user.id,
          employeeCode: await allocateNextEmployeeCode(mock.tenantId),
          firstName,
          lastName,
          email,
          role: mock.role,
          driverLicense: mock.role === "EMPLOYEE" ? "DL-TX-88421" : undefined,
          licenseExpiration:
            mock.role === "EMPLOYEE"
              ? new Date("2027-06-30T00:00:00.000Z")
              : undefined,
          isActive: true,
        },
        update: {
          userId: user.id,
          firstName,
          lastName,
          role: mock.role,
          isActive: true,
        },
      });

      console.log(`Linked employee profile: ${email}`);
      void employee;
    }
  }

  const unlinked = await prisma.employee.findMany({
    where: { userId: null, isActive: true },
  });

  for (const employee of unlinked) {
    await provisionUserForEmployee(employee.tenantId, {
      id: employee.id,
      email: employee.email,
      role: employee.role,
      firstName: employee.firstName,
      lastName: employee.lastName,
    });
    console.log(`Backfilled portal user for: ${employee.email}`);
  }

  console.log("\nDefault portal password for seeded accounts:", DEFAULT_PASSWORD);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
