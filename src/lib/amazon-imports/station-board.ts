import { prisma } from "@/lib/prisma";
import { buildDvicTimeRows } from "@/lib/amazon-imports/dvic";
import { formatAppDate } from "@/lib/format/date";
import {
  calendarDateKey,
  type AmazonOperationsSnapshot,
} from "@/lib/amazon-imports/operations";
import { dateKeyInTimeZone } from "@/lib/time-zone";
import {
  parseStoredFeeds,
  rosterAssociateCount,
  safetyRowCount,
} from "@/lib/amazon-imports/feeds";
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
      href: "/dashboard/vans",
    };
  }
  if (vans.rows.length === 0 && counted) {
    return {
      title: "Vans",
      value: `${counted[1]} on Amazon`,
      hint: `${vans.summary} Imported ${formatAppDate(vans.importedAt)}.`,
      href: "/dashboard/vans",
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
    href: "/dashboard/vans",
  };
}

export async function loadStationCards(tenantId: string): Promise<StationCard[]> {
  const [operations, feedsImport, dvic, fleetDvic, performance, meal] = await Promise.all([
    loadAmazonOperations(tenantId),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "feeds" },
      orderBy: { createdAt: "desc" },
      select: { summary: true, rawText: true, createdAt: true },
    }),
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
    prisma.amazonImportCapture.findMany({
      where: { tenantId, kind: "meal_break" },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { summary: true, items: true, createdAt: true },
    }),
  ]);

  const dvicRows = dvic ? buildDvicTimeRows(asItemsFromUnknown(dvic.items)) : [];
  const today = dateKeyInTimeZone(new Date(), "America/New_York");
  const datedRows = dvicRows.filter((row) => row.date);
  const todayRows = datedRows.filter((row) => row.date === today);
  const countedRows = todayRows.length > 0 ? todayRows : dvicRows;
  const preTrip = countedRows.filter((row) => /pre/i.test(row.trip)).length;
  const postTrip = countedRows.filter((row) => /post/i.test(row.trip)).length;
  const tiedToVan = countedRows.filter((row) => row.van && row.date).length;
  const todayDvic = fleetDvic?.summary.match(/today's DVIC (\d+) pre-trip, (\d+) post-trip/i);
  const mealRows = Array.isArray(meal) ? meal : meal ? [meal] : [];
  const mealBreaks = mealRows.find((row) => /(\d+) missing/i.test(row.summary)) ?? mealRows[0] ?? null;
  const mealItems = mealRows.flatMap((row) => asItemsFromUnknown(row.items));
  const gaps = mealItems.filter((item) => item.mealGapMinutes != null).length;
  const amazonBreaks = mealItems.filter((item) => item.amazonMealMinutes != null).length;
  const missingBreaks = mealBreaks?.summary.match(/(\d+) missing/i);

  const feedsParsed = feedsImport?.rawText ? parseStoredFeeds(feedsImport.rawText) : null;
  const rosterCount =
    feedsParsed?.feeds?.weekly_roster != null
      ? rosterAssociateCount(feedsParsed.feeds.weekly_roster)
      : null;
  const safetyRows =
    feedsParsed?.feeds?.safety_da_daily != null
      ? safetyRowCount(feedsParsed.feeds.safety_da_daily)
      : null;
  const feedsValue =
    rosterCount != null && safetyRows != null
      ? `${rosterCount} roster · ${safetyRows} safety rows`
      : rosterCount != null
        ? `${rosterCount} roster associates`
        : safetyRows != null
          ? `${safetyRows} safety rows`
          : feedsImport
            ? "Imported"
            : null;

  const cards: StationCard[] = [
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
      value: !mealBreaks
        ? "No import yet"
        : missingBreaks
          ? `${missingBreaks[1]} missing`
          : gaps || amazonBreaks
            ? `${gaps} scan gaps · ${amazonBreaks} Amazon breaks`
            : "Imported",
      hint: mealBreaks
        ? `${mealBreaks.summary}${gaps ? ` · ${gaps} scan gaps` : ""} Imported ${formatAppDate(mealBreaks.createdAt)}.`
        : "The meal break is the long gap when a driver is not scanning. Amazon's own break sits beside it.",
      href: "/dashboard/lunch",
    },
  ];

  if (feedsValue && feedsImport) {
    cards.splice(2, 0, {
      title: "Amazon data feeds",
      value: feedsValue,
      hint: `${feedsImport.summary} Imported ${formatAppDate(feedsImport.createdAt)}.`,
      href: "/dashboard/settings/company?tab=run-log",
    });
  }

  return cards;
}
