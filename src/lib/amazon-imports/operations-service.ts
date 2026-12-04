import { prisma } from "@/lib/prisma";
import {
  asImportItems,
  buildRouteBoard,
  buildVanBoard,
  type AmazonOperationsSnapshot,
} from "@/lib/amazon-imports/operations";

function importerName(row: {
  importedBy: { email: string; employee: { firstName: string; lastName: string } | null } | null;
}): string | null {
  const importer = row.importedBy;
  if (importer?.employee) {
    return `${importer.employee.firstName} ${importer.employee.lastName}`.trim();
  }
  return importer?.email ?? null;
}

const includeImporter = {
  importedBy: {
    select: {
      email: true,
      employee: { select: { firstName: true, lastName: true } },
    },
  },
} as const;

export async function loadAmazonOperations(
  tenantId: string
): Promise<AmazonOperationsSnapshot> {
  const [routes, vans, vehicles] = await Promise.all([
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "routes" },
      orderBy: { createdAt: "desc" },
      include: includeImporter,
    }),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "fleet" },
      orderBy: { createdAt: "desc" },
      include: includeImporter,
    }),
    prisma.vehicle.findMany({
      where: { tenantId, isActive: true },
      select: { vin: true, unitNumber: true, status: true },
      orderBy: { unitNumber: "asc" },
    }),
  ]);

  return {
    routes: routes
      ? buildRouteBoard({
          id: routes.id,
          summary: routes.summary,
          items: asImportItems(routes.items),
          rawText: routes.rawText,
          importedAt: routes.createdAt.toISOString(),
          importedByName: importerName(routes),
        })
      : null,
    vans: vans
      ? buildVanBoard({
          id: vans.id,
          summary: vans.summary,
          items: asImportItems(vans.items),
          importedAt: vans.createdAt.toISOString(),
          importedByName: importerName(vans),
          vehicles,
        })
      : null,
  };
}
