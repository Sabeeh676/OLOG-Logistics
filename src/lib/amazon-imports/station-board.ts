import { prisma } from "@/lib/prisma";
import { buildDvicTimeRows } from "@/lib/amazon-imports/dvic";
import { formatAppDate } from "@/lib/format/date";
import {
  calendarDateKey,
  type AmazonOperationsSnapshot,
} from "@/lib/amazon-imports/operations";
import { loadAmazonOperations } from "@/lib/amazon-imports/operations-service";
import { asItemsFromUnknown } from "@/lib/amazon-imports/service";

export type StationCard = {
  title: string;
  value: string;
  hint: string;
  href: string;
};

function routeCard(operations: AmazonOperationsSnapshot): StationCard {
  const routes = operations.routes;
  if (!routes) {
    return {
      title: "Today's routes",
      value: "No import yet",
      hint: "Import the Amazon routes page to show the daily route count.",
      href: "/dashboard/routes",
    };
  }

  const today = calendarDateKey(new Date());
  const count = routes.countsByDate[today];
  return {
    title: "Today's routes",
    value: count == null ? "Not on this import" : String(count),
    hint: [routes.laterRoutesNote, `Imported ${formatAppDate(routes.importedAt)}. ${routes.summary}`]
      .filter(Boolean)
      .join(" "),
    href: "/dashboard/routes",
  };
}

function vanCard(operations: AmazonOperationsSnapshot): StationCard {
  const vans = operations.vans;
  const counted = vans?.summary.match(/Saved (\d+) vans?/i);
  if (!vans || (vans.rows.length === 0 && !counted)) {
    return {
      title: "Vans",
      value: "No import yet",
      hint: "Import the Amazon van list to match it to the OLOG fleet.",
      href: "/dashboard/routes",
    };
  }
  if (vans.rows.length === 0 && counted) {
    return {
      title: "Vans",
      value: `${counted[1]} on Amazon`,
      hint: `${vans.summary} Imported ${formatAppDate(vans.importedAt)}.`,
      href: "/dashboard/routes",
    };
  }

  const matched = vans.rows.filter((row) => row.matched).length;
  return {
    title: "Vans",
    value: matched > 0 ? `${matched} in fleet` : `${vans.rows.length} on Amazon`,
    hint:
      matched > 0
        ? `${vans.rows.length} on the Amazon list. ${vans.missingCount} of yours were not on that list. Imported ${formatAppDate(vans.importedAt)}.`
        : `${vans.rows.length} on the Amazon list. None matched an OLOG van yet. Imported ${formatAppDate(vans.importedAt)}.`,
    href: "/dashboard/routes",
  };
}

export async function loadStationCards(tenantId: string): Promise<StationCard[]> {
  const [operations, dvic, fleetDvic, performance, meal] = await Promise.all([
    loadAmazonOperations(tenantId),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "dvic" },
      orderBy: { createdAt: "desc" },
      select: { summary: true, items: true, createdAt: true },
    }),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "fleet", summary: { contains: "pre-trip" } },
      orderBy: { createdAt: "desc" },
      select: { summary: true, createdAt: true },
    }),
    prisma.amazonPerformanceSnapshot.findFirst({
      where: { tenantId },
      orderBy: { updatedAt: "desc" },
      select: {
        weekLabel: true,
        overallScore: true,
        overallStanding: true,
        updatedAt: true,
      },
    }),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "meal_break" },
      orderBy: { createdAt: "desc" },
      select: { summary: true, items: true, createdAt: true },
    }),
  ]);

  const dvicRows = dvic ? buildDvicTimeRows(asItemsFromUnknown(dvic.items)) : [];
  const preTrip = dvicRows.filter((row) => /pre/i.test(row.trip)).length;
  const postTrip = dvicRows.filter((row) => /post/i.test(row.trip)).length;
  const tiedToVan = dvicRows.filter((row) => row.van && row.date).length;
  const todayDvic = fleetDvic?.summary.match(/today's DVIC (\d+) pre-trip, (\d+) post-trip/i);
  const mealItems = meal ? asItemsFromUnknown(meal.items) : [];
  const gaps = mealItems.filter((item) => item.mealGapMinutes != null).length;
  const amazonBreaks = mealItems.filter((item) => item.amazonMealMinutes != null).length;
  const missingBreaks = meal?.summary.match(/(\d+) missing/i);

  return [
    routeCard(operations),
    vanCard(operations),
    {
      title: "DVIC",
      value: todayDvic
        ? `${todayDvic[1]} pre-trip · ${todayDvic[2]} post-trip`
        : !dvic
          ? "No import yet"
          : preTrip || postTrip
            ? `${preTrip} pre-trip · ${postTrip} post-trip`
            : "Imported",
      hint: todayDvic && fleetDvic
        ? `Today on the Amazon fleet page. Imported ${formatAppDate(fleetDvic.createdAt)}.`
        : dvic
          ? `${tiedToVan} tied to a van and a day. ${dvic.summary} Imported ${formatAppDate(dvic.createdAt)}.`
          : "Import the Amazon inspection file to show pre-trip and post-trip times.",
      href: "/dashboard/dvic",
    },
    {
      title: "Weekly performance",
      value: performance
        ? [performance.overallScore, performance.overallStanding].filter((part) => part != null && part !== "").join(" · ") ||
          "Imported"
        : "No import yet",
      hint: performance
        ? `${performance.weekLabel ?? "Latest week"}. Scorecard lines are on the performance page. Updated ${formatAppDate(performance.updatedAt)}.`
        : "Import the Amazon Performance page to show the weekly score.",
      href: "/dashboard/performance",
    },
    {
      title: "Meal breaks",
      value: !meal
        ? "No import yet"
        : missingBreaks
          ? `${missingBreaks[1]} missing`
          : gaps || amazonBreaks
            ? `${gaps} scan gaps · ${amazonBreaks} Amazon breaks`
            : "Imported",
      hint: meal
        ? `${meal.summary} Imported ${formatAppDate(meal.createdAt)}.`
        : "The meal break is the long gap when a driver is not scanning. Amazon's own break sits beside it.",
      href: "/dashboard/lunch",
    },
  ];
}
