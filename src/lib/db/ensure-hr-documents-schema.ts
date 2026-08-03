import { prisma } from "@/lib/prisma";

let hrDocumentsSchemaReady = false;

export function resetHrDocumentsSchemaCache(): void {
  hrDocumentsSchemaReady = false;
}

async function enumValueExists(
  enumName: string,
  enumValue: string
): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1
      FROM pg_enum e
      JOIN pg_type t ON e.enumtypid = t.oid
      WHERE t.typname = ${enumName}
        AND e.enumlabel = ${enumValue}
    ) AS "exists"
  `;
  return Boolean(rows[0]?.exists);
}

/** Idempotent DDL for employee document category enum values (Netlify-safe). */
export async function ensureHrDocumentsSchema(): Promise<void> {
  try {
    for (const value of [
      "DRIVER_LICENSE_FRONT",
      "DRIVER_LICENSE_BACK",
      "SSN_CARD",
    ] as const) {
      if (await enumValueExists("EmployeeDocumentCategory", value)) continue;
      await prisma.$executeRawUnsafe(
        `ALTER TYPE "EmployeeDocumentCategory" ADD VALUE '${value}';`
      );
    }
    hrDocumentsSchemaReady = true;
  } catch (error) {
    console.error("[ensure-hr-documents-schema]", error);
    throw error;
  }
}

export function isHrDocumentsSchemaReady(): boolean {
  return hrDocumentsSchemaReady;
}
