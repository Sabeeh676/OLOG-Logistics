import { ensureSecurityProfilesSchema } from "../src/lib/db/ensure-security-profiles-schema.ts";
import { prisma } from "../src/lib/prisma.ts";

try {
  await ensureSecurityProfilesSchema();
  console.log("[schema] Security profile tables ready.");
} catch (error) {
  console.error("[schema] Failed to ensure security profile tables:", error);
  process.exit(1);
} finally {
  await prisma.$disconnect();
}
