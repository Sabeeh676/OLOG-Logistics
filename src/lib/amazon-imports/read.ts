import { readMealMinutes, routeCodeInText } from "@/lib/amazon-imports/meal-gap";

export const AMAZON_IMPORT_KINDS = [
  "performance",
  "daily",
  "routes",
  "fleet",
  "dvic",
  "meal_break",
  "report",
  "invoice",
  "rate_card",
  "feeds",
  "invoice_recon",
  "fleet_invoices",
] as const;

export type AmazonImportKind = (typeof AMAZON_IMPORT_KINDS)[number];

export function isAmazonImportKind(value: string): value is AmazonImportKind {
  return (AMAZON_IMPORT_KINDS as readonly string[]).includes(value);
}

export type AmazonImportItem = {
  label: string;
  detail: string | null;
  driver?: string | null;
  date?: string | null;
  fleetType?: string | null;
  seconds?: number | null;
  /** Van, VIN, or vehicle name on a DVIC row. */
  van?: string | null;
  plate?: string | null;
  make?: string | null;
  model?: string | null;
  year?: string | null;
  status?: string | null;
  ownership?: string | null;
  registration?: string | null;
  /** Longest gap between package scans, in minutes. */
  mealGapMinutes?: number | null;
  /** Break Amazon recorded, in minutes. */
  amazonMealMinutes?: number | null;
  safetyStanding?: string | null;
  qualityStanding?: string | null;
};

export type AmazonImportRead = {
  kind: AmazonImportKind;
  label: string;
  summary: string;
  items: AmazonImportItem[];
};

const KIND_LABELS: Record<AmazonImportKind, string> = {
  performance: "Weekly performance",
  daily: "Daily performance",
  routes: "Routes",
  fleet: "Vans",
  dvic: "DVIC",
  meal_break: "Lunch breaks",
  report: "Amazon report",
  invoice: "Invoices",
  rate_card: "Rate card",
  feeds: "Amazon feeds",
  invoice_recon: "Invoice recon",
  fleet_invoices: "Fleet invoices",
};

function pageUrl(sourceUrl: string): string {
  try {
    const url = new URL(sourceUrl);
    return `${url.pathname}${url.search}`.toLowerCase();
  } catch {
    return sourceUrl.toLowerCase();
  }
}

function amazonDenied(text: string): boolean {
  return /no access|not authorized|request access|there is no information for this page/i.test(
    text.slice(0, 2500)
  );
}

function collapse(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function includesAny(haystack: string, needles: string[]): boolean {
  return needles.some((needle) => haystack.includes(needle));
}

export function classifyAmazonPage(input: {
  sourceUrl: string;
  pageTitle?: string | null;
  rawText: string;
}): AmazonImportKind | null {
  const url = pageUrl(input.sourceUrl);
  const head = `${url} ${input.pageTitle ?? ""} ${input.rawText.slice(0, 2500)}`.toLowerCase();

  if (/dvic insights/i.test(input.pageTitle ?? "")) return "report";
  if (/scan gaps/i.test(input.pageTitle ?? "") || /longest gap/i.test(head)) return "meal_break";
  if (/^daily performance$/i.test(input.pageTitle ?? "") || /^daily performance\b/i.test(input.rawText.trim())) {
    return "daily";
  }

  if (url.includes("flexpayments/invoices")) return "invoice";
  if (url.includes("flexpayments/rates")) return "rate_card";

  if (
    url.includes("dashboardid=") ||
    url.includes("pageid=dsp_safety") ||
    url.includes("pageid=dsp_quality") ||
    url.includes("pageid=dsp_delivery") ||
    url.includes("pageid=dsp_supp_reports")
  ) {
    return "report";
  }

  if (
    url.includes("compliance-dashboard") &&
    includesAny(head, ["missing breaks", "meal waiver", "first break", "shorter break"])
  ) {
    return "meal_break";
  }

  if (
    includesAny(head, ["meal break", "lunch break", "amazon meal break", "rest break"]) ||
    (head.includes("lunch") && includesAny(head, ["clock in", "clock out", "clock-in", "clock-out"]))
  ) {
    return "meal_break";
  }

  if (
    url.includes("dspconsole") ||
    (includesAny(head, ["itineraries"]) &&
      includesAny(head, ["work summary", "on-road safety", "delivery completion rate", "capacity planning"]))
  ) {
    return "daily";
  }
  if (url.includes("fleet-management") || head.includes("my vehicles")) return "fleet";

  if (
    includesAny(head, [
      "total assigned routes",
      "capacity information",
      "scheduled routes",
      "route target",
    ]) &&
    !head.includes("overall standing")
  ) {
    return "routes";
  }

  if (
    url.includes("pageid=dsp_dashboard") ||
    includesAny(head, ["overall standing", "safety and compliance", "service reliability"])
  ) {
    return "performance";
  }

  if (
    includesAny(head, [
      "dvic",
      "pre-trip",
      "pre trip",
      "post-trip",
      "post trip",
      "vehicle inspection",
    ])
  ) {
    return "dvic";
  }

  if (
    url.includes("vehicle") ||
    url.includes("fleet") ||
    /[a-hj-npr-z0-9]{17}/i.test(input.rawText.slice(0, 8000))
  ) {
    return "fleet";
  }

  if (url.includes("capacity") || url.includes("routing") || url.includes("schedule")) {
    return "routes";
  }

  return null;
}

function lineValues(line: string): string[] {
  return line
    .split(/\s+/)
    .map((token) => token.replace(/,/g, ""))
    .filter((token) => /^(?:\d+(?:\.\d+)?|[-—–])$/.test(token));
}

const CAPACITY_DAY =
  /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat),\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})$/i;

const MONTH_NUMBERS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

export type CapacityPlanDay = {
  weekday: string;
  date: string;
  scheduled: number | null;
  target: number | null;
};

export type CapacityPlan = {
  weekLabel: string | null;
  authorized: number | null;
  days: CapacityPlanDay[];
};

function pageLines(text: string): string[] {
  return text.split(/\n/).map((line) => collapse(line)).filter(Boolean);
}

function sevenDailyNumbers(lines: string[], label: RegExp): Array<number | null> | null {
  for (let index = 0; index < lines.length; index += 1) {
    if (!label.test(lines[index] ?? "")) continue;
    const values: Array<number | null> = [];
    for (const line of lines.slice(index + 1)) {
      if (/^[-—–]$/.test(line)) values.push(null);
      else if (/^\d+$/.test(line)) values.push(Number(line));
      else if (values.length > 0) break;
      if (values.length === 7) return values;
    }
  }
  return null;
}

function capacityDayHeaders(lines: string[], year: number): Array<{ weekday: string; date: string }> {
  const headers: Array<{ weekday: string; month: number; day: number }> = [];
  for (let index = 0; index <= lines.length - 7; index += 1) {
    const run = lines.slice(index, index + 7).map((line) => line.match(CAPACITY_DAY));
    if (run.every(Boolean)) {
      headers.push(
        ...run.map((match) => ({
          weekday: `${match![1].slice(0, 1).toUpperCase()}${match![1].slice(1, 3).toLowerCase()}`,
          month: MONTH_NUMBERS[match![2].slice(0, 3).toLowerCase()] ?? 0,
          day: Number(match![3]),
        }))
      );
      break;
    }
  }
  if (headers.length !== 7 || headers.some((header) => header.month < 1)) return [];

  let currentYear = year;
  let previousMonth = 0;
  return headers.map((header) => {
    if (previousMonth && header.month < previousMonth) currentYear += 1;
    previousMonth = header.month;
    const month = String(header.month).padStart(2, "0");
    const day = String(header.day).padStart(2, "0");
    return { weekday: header.weekday, date: `${currentYear}-${month}-${day}` };
  });
}

export function readCapacityPlan(text: string): CapacityPlan | null {
  const lines = pageLines(text);
  const weekLabel = text.match(/Week\s+\d+:[^\n]{0,80}/i)?.[0] ?? null;
  const yearMatch = (weekLabel ?? text).match(/\b(20\d{2})\b/);
  const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
  const headers = capacityDayHeaders(lines, year);
  const scheduled = sevenDailyNumbers(lines, /^scheduled routes$/i);
  if (headers.length !== 7 || !scheduled) return null;

  const target = sevenDailyNumbers(lines, /^route target\b/i);
  const authorizedLine = lines.findIndex((line) => /authorized fleet size/i.test(line));
  const authorizedValue =
    authorizedLine >= 0 ? lines[authorizedLine + 1]?.match(/^\d+$/)?.[0] : null;
  return {
    weekLabel: weekLabel ? collapse(weekLabel) : null,
    authorized: authorizedValue ? Number(authorizedValue) : null,
    days: headers.map((header, index) => ({
      weekday: header.weekday,
      date: header.date,
      scheduled: scheduled[index] ?? null,
      target: target?.[index] ?? null,
    })),
  };
}

function assignedRouteValues(text: string): string[] {
  const lines = text.split(/\n/).map((line) => line.trim()).filter(Boolean);
  const labelIndex = lines.findIndex((line) => /total assigned routes/i.test(line));
  if (labelIndex < 0) return [];
  const window = lines.slice(labelIndex, labelIndex + 12);

  for (const line of window) {
    const values = lineValues(line);
    if (values.length >= 5 && values.length <= 8) {
      return values.slice(0, 7);
    }
  }

  const nearby = text.slice(text.toLowerCase().indexOf("total assigned routes"), 700);
  const values = lineValues(nearby.replace(/week\s+\d+[^\n]*/i, " "));
  return values.slice(0, 7);
}

function readRoutes(text: string): AmazonImportRead {
  if (/^route targets\b/i.test(text.trim())) {
    const items: AmazonImportItem[] = [];
    for (const line of text.split(/\n/).map((row) => row.trim())) {
      const match = line.match(/^(20\d{2}-\d{2}-\d{2})\s+(\d+)$/);
      if (!match) continue;
      items.push({ label: match[1], detail: `${match[2]} target` });
    }
    return {
      kind: "routes",
      label: KIND_LABELS.routes,
      summary: `Route targets: ${items.length} day${items.length === 1 ? "" : "s"}.`,
      items,
    };
  }

  const plan = readCapacityPlan(text);
  if (plan) {
    const scheduled = plan.days.map((day) => (day.scheduled == null ? "-" : String(day.scheduled)));
    return {
      kind: "routes",
      label: KIND_LABELS.routes,
      summary: [
        plan.weekLabel,
        plan.authorized ? `${plan.authorized} authorized vans` : null,
        `scheduled ${scheduled.join(", ")}`,
      ]
        .filter(Boolean)
        .join(" · "),
      items: plan.days.map((day) => ({
        label: day.weekday,
        detail: day.scheduled == null ? "No routes" : `${day.scheduled} routes`,
      })),
    };
  }

  const week = text.match(/Week\s+\d+[^\n]{0,60}/i)?.[0] ?? null;
  const authorized = text.match(/Authorized vehicles:\s*(\d+)/i)?.[1] ?? null;
  const assigned = assignedRouteValues(text);
  const items: AmazonImportItem[] = assigned.map((value, index) => ({
    label: `Day ${index + 1}`,
    detail: value === "-" || value === "—" || value === "–" ? "No routes" : `${value} routes`,
  }));

  const parts = [
    week ? collapse(week) : null,
    authorized ? `${authorized} authorized vans` : null,
    assigned.length ? `assigned ${assigned.join(", ")}` : null,
  ].filter(Boolean);

  return {
    kind: "routes",
    label: KIND_LABELS.routes,
    summary: parts.length
      ? parts.join(" · ")
      : "Saved the routes page. The daily counts were not in a table this import could read yet.",
    items,
  };
}

function firstCount(text: string, label: string): number | null {
  const match = text.match(new RegExp(`${label}[^\\d]{0,24}(\\d+)`, "i"));
  if (!match?.[1]) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function readFleet(text: string): AmazonImportRead {
  const vins = Array.from(new Set((text.match(/\b[A-HJ-NPR-Z0-9]{17}\b/gi) ?? []).map((vin) => vin.toUpperCase())));
  const items: AmazonImportItem[] = vins.slice(0, 200).map((vin) => ({
    label: vin,
    detail: "VIN",
  }));
  const registered = firstCount(text, "Registered vehicles");
  const active = firstCount(text, "\\bActive\\b");
  const operational = firstCount(text, "Operational");
  const grounded = firstCount(text, "Grounded");
  const preTrip = firstCount(text, "pre-trip");
  const postTrip = firstCount(text, "post-trip");
  const count = vins.length || registered || active || 0;
  const parts = [
    count ? `${count} van${count === 1 ? "" : "s"}` : null,
    operational != null ? `${operational} operational` : null,
    grounded != null ? `${grounded} grounded` : null,
    preTrip != null || postTrip != null
      ? `today's DVIC ${preTrip ?? 0} pre-trip, ${postTrip ?? 0} post-trip`
      : null,
  ].filter(Boolean);

  return {
    kind: "fleet",
    label: KIND_LABELS.fleet,
    summary: parts.length
      ? `Saved ${parts.join(". ")}.`
      : "Saved the van page. No vehicle list was detected in the text yet.",
    items,
  };
}

function readNumberedLines(text: string, title: string, kind: AmazonImportKind): AmazonImportRead {
  if (amazonDenied(text)) {
    return {
      kind,
      label: title,
      summary: `${title}: Amazon did not give this login access.`,
      items: [],
    };
  }

  const items: AmazonImportItem[] = [];
  for (const line of text.split(/\n/).map((row) => collapse(row)).filter(Boolean)) {
    if (/\b[A-HJ-NPR-Z0-9]{17}\b/i.test(line)) continue;
    if (/^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}$/.test(line)) continue;
    if (
      kind === "report" &&
      /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}\b/.test(line) &&
      !/dashboard|report|week|compliance|score|rate|trip|van|defect/i.test(line)
    ) {
      continue;
    }
    if (/site terms|privacy notice|all rights reserved|copyright|©/i.test(line)) continue;
    if (/^showing reports for/i.test(line)) continue;
    if (/^\d{1,3}$/.test(line)) continue;
    if (!/\d/.test(line) || line.length > 140) continue;
    items.push({ label: line.slice(0, 120), detail: null });
    if (items.length >= 24) break;
  }

  return {
    kind,
    label: title,
    summary: items.length
      ? `${title}: ${items.slice(0, 4).map((item) => item.label).join(" · ")}`
      : `${title}: saved. Station numbers were not in a layout this import could read yet.`,
    items,
  };
}

function readDaily(text: string): AmazonImportRead {
  if (/^daily performance\b/i.test(text.trim())) {
    const day = text.match(/Showing data for [^\n]+/i)?.[0] ?? null;
    const items = text
      .split(/\n/)
      .map((line) => collapse(line))
      .filter((line) => line.includes(":") && !/^daily performance$/i.test(line) && !/^showing data for /i.test(line))
      .slice(0, 40)
      .map((line) => ({ label: line.slice(0, 120), detail: null }));
    const highlights = items.slice(0, 6).map((item) => item.label);
    return {
      kind: "daily",
      label: KIND_LABELS.daily,
      summary: ["Daily performance", day, ...highlights].filter(Boolean).join(" · ") || "Saved today's station performance.",
      items,
    };
  }
  return readNumberedLines(text, KIND_LABELS.daily, "daily");
}

function metricLine(text: string, label: string): string | null {
  const match = text.match(
    new RegExp(
      `${label}[\\s\\S]{0,80}?(Fantastic\\+|Fantastic|Great|Fair|Poor|No Data)(?:[\\s\\S]{0,24}?(\\d+\\.\\d+%?|\\d+%))?`,
      "i"
    )
  );
  if (!match) return null;
  return [label, match[1], match[2]].filter(Boolean).join(" ");
}

function readSafety(text: string): AmazonImportRead {
  const day = text.match(/Showing data for [A-Za-z]+ \d{1,2}, \d{4}/i)?.[0] ?? null;
  const score = text.match(/On-Road Safety Score[\s\S]{0,40}?(Fantastic\+|Fantastic|Great|Fair|Poor)/i)?.[1] ?? null;
  const parts = [
    day,
    score ? `On-road safety ${score}` : null,
    metricLine(text, "Seatbelt-Off Rate"),
    metricLine(text, "Speeding Event Rate"),
    metricLine(text, "Distractions Rate"),
    metricLine(text, "Following Distance Rate"),
    metricLine(text, "Sign/Signal Violations"),
  ].filter(Boolean);
  return {
    kind: "report",
    label: "Safety",
    summary: parts.length ? `Safety: ${parts.join(" · ")}` : "Safety: saved.",
    items: parts.map((label) => ({ label: String(label).slice(0, 120), detail: null })),
  };
}

function readQuality(text: string): AmazonImportRead {
  const day = text.match(/Showing data for [A-Za-z]+ \d{1,2}, \d{4}/i)?.[0] ?? null;
  const parts = [
    day,
    metricLine(text, "POD Acceptance Rate"),
    metricLine(text, "Delivery Success Behaviors"),
    metricLine(text, "Pickup Success Behaviors"),
    /Packages Returned to Station[\s\S]{0,40}?No Data/i.test(text)
      ? "Packages returned to station No Data"
      : null,
    /Customer Delivery Feedback[\s\S]{0,40}?No Data/i.test(text)
      ? "Customer delivery feedback No Data"
      : null,
  ].filter(Boolean);
  return {
    kind: "report",
    label: "Quality",
    summary: parts.length ? `Quality: ${parts.join(" · ")}` : "Quality: saved.",
    items: parts.map((label) => ({ label: String(label).slice(0, 120), detail: null })),
  };
}

export function readReport(text: string, pageTitle?: string | null): AmazonImportRead {
  const title = collapse(pageTitle || KIND_LABELS.report).slice(0, 180);
  if (/^safety$/i.test(title) || /seatbelt-off rate/i.test(text)) return readSafety(text);
  if (/^quality$/i.test(title) || /pod acceptance rate/i.test(text)) return readQuality(text);
  if (/supplementary performance reports/i.test(text) && /date of creation/i.test(text)) {
    return {
      kind: "report",
      label: title,
      summary: `${title}: the report list was saved. The report itself did not open.`,
      items: [],
    };
  }
  if (/showing reports for week/i.test(text) && /dispute data/i.test(text)) {
    return {
      kind: "report",
      label: title,
      summary: `${title}: the report itself did not open.`,
      items: [],
    };
  }
  if (text.length < 400 && /site terms|privacy notice/i.test(text)) {
    return {
      kind: "report",
      label: title,
      summary: `${title}: the report itself did not open.`,
      items: [],
    };
  }
  return readNumberedLines(text, title, "report");
}

function readInvoice(text: string): AmazonImportRead {
  return readNumberedLines(text, KIND_LABELS.invoice, "invoice");
}

function readRateCard(text: string): AmazonImportRead {
  return readNumberedLines(text, KIND_LABELS.rate_card, "rate_card");
}

function readDvic(text: string): AmazonImportRead {
  const lines = text.split(/\n/).map((line) => collapse(line)).filter(Boolean);
  const items: AmazonImportItem[] = [];

  for (const line of lines) {
    const kind = /post[-\s]?trip/i.test(line)
      ? "Post-trip"
      : /pre[-\s]?trip|dvic/i.test(line)
        ? "Pre-trip"
        : null;
    const duration = line.match(
      /(\d+\s*(?:min|m)\b(?:\s*\d+\s*(?:sec|s)\b)?|\d+\s*(?:sec|seconds|s)\b|\d{1,2}:\d{2}(?::\d{2})?)/i
    );
    if (!duration) continue;
    const vin = line.match(/\b[A-HJ-NPR-Z0-9]{17}\b/i)?.[0]?.toUpperCase() ?? null;
    items.push({
      label: kind ?? "DVIC",
      detail: duration?.[1] ?? line.slice(0, 80),
      van: vin,
    });
    if (items.length >= 80) break;
  }

  const pre = items.filter((item) => item.label === "Pre-trip").length;
  const post = items.filter((item) => item.label === "Post-trip").length;
  const summaryParts = [
    pre ? `${pre} pre-trip` : null,
    post ? `${post} post-trip` : null,
    !pre && !post && items.length ? `${items.length} inspection time${items.length === 1 ? "" : "s"}` : null,
  ].filter(Boolean);

  return {
    kind: "dvic",
    label: KIND_LABELS.dvic,
    summary: summaryParts.length
      ? `Saved DVIC times: ${summaryParts.join(", ")}.`
      : "Saved the DVIC page. Inspection times were not in a layout this import could read yet.",
    items,
  };
}

function countNear(text: string, label: string): number | null {
  const match = text.match(new RegExp(`${label}[^\\d]{0,40}(\\d+)`, "i"));
  if (!match?.[1]) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function readMealBreaks(text: string): AmazonImportRead {
  if (/^scan gaps\b/i.test(text.trim())) {
    const day = text.match(/Showing data for [^\n]+/i)?.[0] ?? null;
    const items: AmazonImportItem[] = [];
    for (const line of text.split(/\n/).map((row) => collapse(row)).filter(Boolean)) {
      const meals = readMealMinutes(line);
      if (meals.mealGapMinutes == null && meals.amazonMealMinutes == null) continue;
      items.push({
        label: line.slice(0, 80),
        detail: line.slice(0, 160),
        mealGapMinutes: meals.mealGapMinutes,
        amazonMealMinutes: meals.amazonMealMinutes,
      });
      if (items.length >= 200) break;
    }
    const gaps = items.filter((item) => item.mealGapMinutes != null).length;
    return {
      kind: "meal_break",
      label: KIND_LABELS.meal_break,
      summary: [`Scan gaps`, day, gaps ? `${gaps} longest gaps` : null].filter(Boolean).join(" · "),
      items,
    };
  }

  const missing = countNear(text, "missing breaks");
  const delayed = countNear(text, "delayed breaks");
  const shorter = countNear(text, "shorter break");
  if (missing != null || delayed != null || shorter != null) {
    const parts = [
      missing != null ? `${missing} missing` : null,
      delayed != null ? `${delayed} delayed` : null,
      shorter != null ? `${shorter} short` : null,
    ].filter(Boolean);
    return {
      kind: "meal_break",
      label: KIND_LABELS.meal_break,
      summary: `Breaks: ${parts.join(", ")}.`,
      items: [],
    };
  }

  const lines = text.split(/\n/).map((line) => collapse(line)).filter(Boolean);
  const items: AmazonImportItem[] = [];

  for (const line of lines) {
    const times = line.match(/\d{1,2}:\d{2}\s*(?:AM|PM)?/gi) ?? [];
    const meals = readMealMinutes(line);
    const hasMeal = meals.mealGapMinutes != null || meals.amazonMealMinutes != null;
    if (times.length === 0 && !/clock/i.test(line) && !hasMeal) continue;
    items.push({
      label: times.length >= 2 ? `${times[0]} – ${times[1]}` : "Lunch break",
      detail: line.slice(0, 160),
      mealGapMinutes: meals.mealGapMinutes,
      amazonMealMinutes: meals.amazonMealMinutes,
    });
    if (items.length >= 80) break;
  }

  const gaps = items.filter((item) => item.mealGapMinutes != null).length;
  const amazon = items.filter((item) => item.amazonMealMinutes != null).length;
  const mealNote = [
    gaps ? `${gaps} scan gap${gaps === 1 ? "" : "s"}` : null,
    amazon ? `${amazon} Amazon break${amazon === 1 ? "" : "s"}` : null,
  ].filter(Boolean);

  return {
    kind: "meal_break",
    label: KIND_LABELS.meal_break,
    summary: items.length
      ? `Saved ${items.length} lunch row${items.length === 1 ? "" : "s"}${mealNote.length ? ` · ${mealNote.join(" · ")}` : ""}.`
      : "Saved the lunch page. Break times were not in a layout this import could read yet.",
    items,
  };
}

function readPerformance(text: string): AmazonImportRead {
  const week = text.match(/Week\s+\d+[^\n]{0,40}/i)?.[0] ?? null;
  const standing = text.match(/Overall Standing[\s\S]{0,80}?(Fantastic\+|Fantastic|Great|Fair|Poor)/i)?.[1] ?? null;
  const score = text.match(/Overall Standing[\s\S]{0,80}?(\d+(?:\.\d+)?)/i)?.[1] ?? null;
  return {
    kind: "performance",
    label: KIND_LABELS.performance,
    summary: [week ? collapse(week) : null, score, standing].filter(Boolean).join(" · ") ||
      "Saved the Performance page.",
    items: [],
  };
}

export function readAmazonPage(input: {
  sourceUrl: string;
  pageTitle?: string | null;
  rawText: string;
}): AmazonImportRead | null {
  const kind = classifyAmazonPage(input);
  if (!kind) return null;

  switch (kind) {
    case "routes":
      return readRoutes(input.rawText);
    case "fleet":
      return readFleet(input.rawText);
    case "dvic":
      return readDvic(input.rawText);
    case "meal_break":
      return readMealBreaks(input.rawText);
    case "performance":
      return readPerformance(input.rawText);
    case "daily":
      return readDaily(input.rawText);
    case "report":
      return readReport(input.rawText, input.pageTitle);
    case "invoice":
      return readInvoice(input.rawText);
    case "rate_card":
      return readRateCard(input.rawText);
    default:
      return null;
  }
}
