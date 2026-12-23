import { prisma } from "@/lib/prisma";
import {
  buildRouteBoardFromFeedsCapture,
  mergeRouteBoards,
} from "@/lib/amazon-imports/feeds";
import {
  applyRouteTargets,
  asImportItems,
  buildRouteBoard,
  buildVanBoard,
  calendarDateKey,
  raiseRouteCounts,
  type AmazonOperationsSnapshot,
  type RouteBoard,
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
  const [routeRows, feedsCapture, vans, vehicles] = await Promise.all([
    prisma.amazonImportCapture.findMany({
      where: {
        tenantId,
        kind: "routes",
        NOT: [{ pageTitle: "Today routes" }, { pageTitle: "Today itineraries" }],
      },
      orderBy: { createdAt: "desc" },
      take: 12,
      include: includeImporter,
    }),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "feeds" },
      orderBy: { createdAt: "desc" },
      include: includeImporter,
    }),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "fleet", itemCount: { gt: 0 } },
      orderBy: { createdAt: "desc" },
      include: includeImporter,
    }).then(
      (withVins) =>
        withVins ??
        prisma.amazonImportCapture.findFirst({
          where: { tenantId, kind: "fleet" },
          orderBy: { createdAt: "desc" },
          include: includeImporter,
        })
    ),
    prisma.vehicle.findMany({
      where: { tenantId, isActive: true },
      select: { vin: true, unitNumber: true, status: true },
      orderBy: { unitNumber: "asc" },
    }),
  ]);

  const scheduledRows = routeRows.filter((row) => row.pageTitle !== "Route targets");
  const demand = routeRows.find((row) => row.pageTitle === "Route targets") ?? null;
  const routeBoards: RouteBoard[] = scheduledRows.map((routes) =>
    buildRouteBoard({
      id: routes.id,
      summary: routes.summary,
      items: asImportItems(routes.items),
      rawText: routes.rawText,
      importedAt: routes.createdAt.toISOString(),
      importedByName: importerName(routes),
    })
  );
  const readableIndex = routeBoards.findIndex((board) => board.days.length > 0);
  const latestRoutes =
    readableIndex >= 0 ? routeBoards[readableIndex] : (routeBoards[0] ?? null);
  const latestDay = latestRoutes ? calendarDateKey(new Date(latestRoutes.importedAt)) : null;
  const earlierToday = latestDay
    ? routeBoards
        .slice(readableIndex >= 0 ? readableIndex + 1 : 1)
        .filter((board) => calendarDateKey(new Date(board.importedAt)) === latestDay)
    : [];

  let routes: RouteBoard | null = latestRoutes
    ? applyRouteTargets(raiseRouteCounts(latestRoutes, earlierToday), demand?.rawText ?? null)
    : null;

  const feedsRoutes = feedsCapture?.rawText
    ? buildRouteBoardFromFeedsCapture({
        id: feedsCapture.id,
        rawText: feedsCapture.rawText,
        importedAt: feedsCapture.createdAt.toISOString(),
        importedByName: importerName(feedsCapture),
      })
    : null;
  if (feedsRoutes) {
    routes = routes ? mergeRouteBoards(routes, feedsRoutes) : feedsRoutes;
  }

  return {
    routes,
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
