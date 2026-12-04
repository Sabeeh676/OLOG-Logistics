export const AMAZON_IMPORT_KINDS = [
  "performance",
  "routes",
  "fleet",
  "dvic",
  "meal_break",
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
};

export type AmazonImportRead = {
  kind: AmazonImportKind;
  label: string;
  summary: string;
  items: AmazonImportItem[];
};

const KIND_LABELS: Record<AmazonImportKind, string> = {
  performance: "Performance",
  routes: "Routes",
  fleet: "Vans",
  dvic: "DVIC",
  meal_break: "Lunch breaks",
};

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
  let url = "";
  try {
    url = new URL(input.sourceUrl).pathname.toLowerCase() + new URL(input.sourceUrl).search.toLowerCase();
  } catch {
    url = input.sourceUrl.toLowerCase();
  }

  const head = `${url} ${input.pageTitle ?? ""} ${input.rawText.slice(0, 2500)}`.toLowerCase();

  if (url.includes("fleet-management") || head.includes("my vehicles")) {
    return "fleet";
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
    includesAny(head, ["meal break", "lunch break", "amazon meal break"]) ||
    (head.includes("lunch") && includesAny(head, ["clock in", "clock out", "clock-in", "clock-out"]))
  ) {
    return "meal_break";
  }

  if (
    url.includes("/performance") ||
    includesAny(head, ["overall standing", "safety and compliance", "service reliability"])
  ) {
    return "performance";
  }

  if (
    includesAny(head, [
      "total assigned routes",
      "capacity information",
      "authorized vehicles",
      "route target",
    ])
  ) {
    return "routes";
  }

  if (
    url.includes("vehicle") ||
    url.includes("fleet") ||
    includesAny(head, ["my vehicles", "authorized vehicles"]) ||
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

function readFleet(text: string): AmazonImportRead {
  const vins = Array.from(
    new Set(text.match(/\b[A-HJ-NPR-Z0-9]{17}\b/gi) ?? [])
  );
  const vanNumbers = Array.from(
    new Set(text.match(/\b(?:OLOG\s*)?\d{1,4}\b/g) ?? [])
  ).slice(0, 80);
  const items: AmazonImportItem[] = vins.slice(0, 80).map((vin) => ({
    label: vin,
    detail: "VIN",
  }));

  const count = vins.length || (vanNumbers.length > 5 ? vanNumbers.length : 0);
  return {
    kind: "fleet",
    label: KIND_LABELS.fleet,
    summary: count
      ? `Saved ${count} van${count === 1 ? "" : "s"} from the Amazon fleet page.`
      : "Saved the van page. No vehicle list was detected in the text yet.",
    items,
  };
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
    items.push({
      label: kind ?? "DVIC",
      detail: duration?.[1] ?? line.slice(0, 80),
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

function readMealBreaks(text: string): AmazonImportRead {
  const lines = text.split(/\n/).map((line) => collapse(line)).filter(Boolean);
  const items: AmazonImportItem[] = [];

  for (const line of lines) {
    const times = line.match(/\d{1,2}:\d{2}\s*(?:AM|PM)?/gi) ?? [];
    if (times.length === 0 && !/clock/i.test(line)) continue;
    items.push({
      label: times.length >= 2 ? `${times[0]} – ${times[1]}` : "Lunch break",
      detail: line.slice(0, 120),
    });
    if (items.length >= 80) break;
  }

  return {
    kind: "meal_break",
    label: KIND_LABELS.meal_break,
    summary: items.length
      ? `Saved ${items.length} lunch break${items.length === 1 ? "" : "s"}.`
      : "Saved the lunch page. Clock-in and clock-out times were not in a layout this import could read yet.",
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
  }
}
