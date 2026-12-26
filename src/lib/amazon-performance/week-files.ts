import { Workbook } from "exceljs";
import { extractText } from "unpdf";
import type { AmazonImportItem } from "@/lib/amazon-imports/read";

export type PerformanceWeekFileKind =
  | "drivers"
  | "rts"
  | "feedback"
  | "concessions"
  | "dsb"
  | "netradyne"
  | "pod";

export type ParsedPerformanceWeekFile = {
  kind: PerformanceWeekFileKind;
  week: string;
  weekLabel: string;
  summary: string;
  items: AmazonImportItem[];
  extra?: ParsedPerformanceWeekFile;
};

const PAGE_TITLES: Record<PerformanceWeekFileKind, string> = {
  drivers: "Weekly driver scorecard",
  rts: "Weekly RTS",
  feedback: "Weekly feedback",
  concessions: "Weekly concessions",
  dsb: "Weekly DSB",
  netradyne: "Weekly Netradyne",
  pod: "Weekly POD",
};

export function performanceWeekPageTitle(kind: PerformanceWeekFileKind): string {
  return PAGE_TITLES[kind];
}

export const PERFORMANCE_WEEK_PAGE_TITLES = Object.values(PAGE_TITLES);

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') {
      quoted = !quoted;
      continue;
    }
    if (ch === "," && !quoted) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function headerKey(value: string): string {
  return value.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function weekLabelFrom(value: string): { week: string; weekLabel: string } {
  const match = value.match(/(\d{4})-W(\d{1,2})/i) || value.match(/week\s*(\d{1,2})/i);
  if (match && match[2]) {
    return { week: `${match[1]}-W${match[2]}`, weekLabel: `Week ${Number(match[2])}` };
  }
  if (match) return { week: `W${match[1]}`, weekLabel: `Week ${Number(match[1])}` };
  return { week: value || "unknown", weekLabel: value || "Week" };
}

function parseTable(text: string, allowEmpty = false): { headers: string[]; rows: string[][] } {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 1 || (!allowEmpty && lines.length < 2)) {
    throw new Error("This Amazon performance file is empty.");
  }
  return {
    headers: splitCsvLine(lines[0]).map(headerKey),
    rows: lines.slice(1).map(splitCsvLine),
  };
}

function cell(row: string[], headers: string[], key: string): string {
  const index = headers.indexOf(key);
  return index >= 0 ? (row[index] ?? "").trim() : "";
}

function firstCell(row: string[], headers: string[], keys: string[]): string {
  for (const key of keys) {
    const value = cell(row, headers, key);
    if (value) return value;
  }
  return "";
}

function driverName(row: string[], headers: string[]): string {
  return firstCell(row, headers, [
    "deliveryassociatename",
    "daname",
    "drivername",
    "associatename",
    "deliveryassociate",
    "driver",
    "da",
  ]);
}

const FEEDBACK_FLAGS: Array<{ key: string; label: string }> = [
  { key: "damishandledpackage", label: "Mishandled package" },
  { key: "dawasunprofessional", label: "Unprofessional" },
  { key: "dadidnotfollowmydeliveryinstructions", label: "Did not follow instructions" },
  { key: "deliveredtowrongaddress", label: "Wrong address" },
  { key: "neverreceiveddelivery", label: "Never received" },
  { key: "receivedwrongitem", label: "Wrong item" },
];

function feedbackReasons(row: string[], headers: string[]): string[] {
  const reasons = FEEDBACK_FLAGS.filter((flag) => /^(1|y|yes|true)$/i.test(cell(row, headers, flag.key))).map(
    (flag) => flag.label
  );
  const detail = firstCell(row, headers, ["feedbackdetails", "feedbacktype", "feedback", "category", "reason", "cdf"]);
  if (detail) reasons.push(detail);
  return reasons.length ? reasons : ["Feedback"];
}

function aggregateFeedback(rows: string[][], headers: string[]): AmazonImportItem[] {
  const byDriver = new Map<string, { count: number; codes: Map<string, number> }>();
  for (const row of rows) {
    const name = driverName(row, headers);
    if (!name) continue;
    const current = byDriver.get(name) ?? { count: 0, codes: new Map<string, number>() };
    current.count += 1;
    for (const reason of feedbackReasons(row, headers)) {
      current.codes.set(reason, (current.codes.get(reason) ?? 0) + 1);
    }
    byDriver.set(name, current);
  }
  return [...byDriver.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .map(([name, row]) => ({
      label: name,
      detail: [...row.codes.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([code, count]) => `${code}: ${count}`)
        .join(" · "),
      seconds: row.count,
      driver: name,
    }));
}

function aggregateByDriver(
  rows: string[][],
  headers: string[],
  reasonKeys: string[],
  fallbackReason: string
): AmazonImportItem[] {
  const byDriver = new Map<string, { count: number; codes: Map<string, number> }>();
  for (const row of rows) {
    const name = driverName(row, headers);
    if (!name) continue;
    const reason = firstCell(row, headers, reasonKeys) || fallbackReason;
    const current = byDriver.get(name) ?? { count: 0, codes: new Map<string, number>() };
    current.count += 1;
    current.codes.set(reason, (current.codes.get(reason) ?? 0) + 1);
    byDriver.set(name, current);
  }
  return [...byDriver.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .map(([name, row]) => ({
      label: name,
      detail: [...row.codes.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([code, count]) => `${code}: ${count}`)
        .join(" · "),
      seconds: row.count,
      driver: name,
    }));
}

const DSB_REASON =
  /simultaneous|delivered\s*>\s*50|no pod|incorrect scan|scanned\s*[-–]?\s*not delivered|unattended|attended delivery/i;

const DSB_FLAGS: Array<{ key: string; label: string }> = [
  { key: "simultaneousdeliveries", label: "Simultaneous deliveries" },
  { key: "delivered50m", label: "Delivered > 50 m" },
  { key: "incorrectscanusageattendeddelivery", label: "Incorrect scan, attended" },
  { key: "incorrectscanusageunattendeddelivery", label: "Incorrect scan, unattended" },
  { key: "nopodondelivery", label: "No POD on delivery" },
  { key: "scannednotdeliverednotreturned", label: "Scanned, not delivered, not returned" },
];

function flagOn(row: string[], headers: string[], key: string): boolean {
  return /^(1|y|yes|true)$/i.test(cell(row, headers, key));
}

function dsbReasons(row: string[], headers: string[]): string[] {
  return DSB_FLAGS.filter((flag) => flagOn(row, headers, flag.key)).map((flag) => flag.label);
}

function isDsbRow(row: string[], headers: string[]): boolean {
  if (dsbReasons(row, headers).length) return true;
  const flag = firstCell(row, headers, ["impactsdsb", "dsb", "dsbimpact", "dsbflag"]);
  if (flag) return /^(y|yes|true|1)$/i.test(flag);
  const reason = firstCell(row, headers, [
    "concessionreason",
    "dsbreason",
    "dsbcategory",
    "reason",
    "defect",
    "category",
    "behavior",
  ]);
  return DSB_REASON.test(reason);
}

function concessionReasons(row: string[], headers: string[]): string[] {
  const reasons = dsbReasons(row, headers);
  const extra = firstCell(row, headers, ["concessionreason", "reason", "category", "defect"]);
  if (extra) reasons.push(extra);
  return reasons.length ? reasons : ["Concession"];
}

function aggregateFlags(
  rows: string[][],
  headers: string[],
  reasonsFor: (row: string[], headers: string[]) => string[]
): AmazonImportItem[] {
  const byDriver = new Map<string, { count: number; codes: Map<string, number> }>();
  for (const row of rows) {
    const name = driverName(row, headers);
    if (!name) continue;
    const current = byDriver.get(name) ?? { count: 0, codes: new Map<string, number>() };
    current.count += 1;
    for (const reason of reasonsFor(row, headers)) {
      current.codes.set(reason, (current.codes.get(reason) ?? 0) + 1);
    }
    byDriver.set(name, current);
  }
  return [...byDriver.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .map(([name, row]) => ({
      label: name,
      detail: [...row.codes.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([code, count]) => `${code}: ${count}`)
        .join(" · "),
      seconds: row.count,
      driver: name,
    }));
}

export function detectPerformanceWeekFile(fileName: string, text: string): PerformanceWeekFileKind | null {
  const lower = fileName.toLowerCase();
  const head = text.slice(0, 800).toLowerCase();
  if (
    lower.includes("dsp_overview") ||
    lower.includes("overview_dashboard") ||
    (lower.includes("driver") && lower.includes("scorecard"))
  ) {
    return "drivers";
  }
  if (lower.includes("quality_rts") || (lower.includes("rts") && lower.endsWith(".csv"))) {
    return "rts";
  }
  if (lower.includes("delivery_feedback") || lower.includes("customer_delivery_feedback")) {
    return "feedback";
  }
  if (lower.includes("delivery_concessions") || lower.includes("dsp_delivery_concessions")) {
    return "concessions";
  }
  if (lower.includes("safety_dashboard") || lower.includes("safety_dsp")) {
    return "netradyne";
  }
  if (lower.includes("overview") || (head.includes("overall standing") && head.includes("overall score"))) {
    return "drivers";
  }
  if (lower.includes("rts") || (head.includes("rts code") && head.includes("tracking id"))) {
    return "rts";
  }
  if (
    lower.includes("feedback") ||
    lower.includes("cdf") ||
    head.includes("customer delivery feedback") ||
    (head.includes("feedback") && head.includes("delivery associate"))
  ) {
    return "feedback";
  }
  if (lower.includes("concession") || head.includes("concession")) {
    return "concessions";
  }
  if (
    lower.includes("safety") ||
    lower.includes("netradyne") ||
    head.includes("event type") ||
    (head.includes("speeding") && head.includes("delivery associate") && !head.includes("overall standing"))
  ) {
    return "netradyne";
  }
  if (lower.includes("pod") || head.includes("photo on delivery") || head.includes("pod reject")) {
    return "pod";
  }
  return null;
}

const TIER_RANK: Record<string, number> = {
  fantastic: 5,
  platinum: 5,
  great: 4,
  gold: 4,
  silver: 3,
  fair: 2,
  bronze: 1,
  poor: 0,
};

function groupStanding(row: string[], headers: string[], keys: string[]): string | null {
  let worst: string | null = null;
  let worstRank = Number.POSITIVE_INFINITY;
  for (const key of keys) {
    const value = cell(row, headers, key);
    if (!value) continue;
    const rank = TIER_RANK[value.toLowerCase()];
    if (rank == null) continue;
    if (rank < worstRank) {
      worstRank = rank;
      worst = value;
    }
  }
  return worst;
}

function summarize(kind: PerformanceWeekFileKind, weekLabel: string, items: AmazonImportItem[], rows: number): string {
  const noun =
    kind === "rts"
      ? "RTS rows"
      : kind === "feedback"
        ? "feedback rows"
        : kind === "concessions"
          ? "concession rows"
          : kind === "dsb"
            ? "DSB rows"
            : kind === "netradyne"
              ? "safety rows"
              : kind === "pod"
                ? "POD rows"
                : "drivers";
  if (kind === "drivers") {
    const platinum = items.filter((item) => /platinum/i.test(item.detail ?? "")).length;
    return `${weekLabel}: ${items.length} drivers, ${platinum} Platinum.`;
  }
  return `${weekLabel}: ${items.length} drivers, ${rows} ${noun}.`;
}

const POD_REJECT_COLUMNS = [
  "Blurry photo",
  "Human in the picture",
  "No package detected",
  "Package in car",
  "Package in hand",
  "Package not clearly visible",
  "Package too close",
  "Photo too dark",
  "Other",
];

function parsePodTable(text: string): AmazonImportItem[] {
  const byDriver = new Map<string, { count: number; codes: Map<string, number> }>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    const match = line.match(/^(.*?)\s+([A-Z][A-Z0-9]{7,})\s+((?:\d+\s+){12}\d+)$/);
    if (!match?.[1] || !match[3]) continue;
    const name = match[1].trim();
    const nums = match[3].split(/\s+/).map(Number);
    const rejects = nums[3] ?? 0;
    if (!name || rejects <= 0) continue;
    const codes = new Map<string, number>();
    POD_REJECT_COLUMNS.forEach((label, index) => {
      const count = nums[4 + index] ?? 0;
      if (count > 0) codes.set(label, count);
    });
    byDriver.set(name, { count: rejects, codes });
  }
  return [...byDriver.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .map(([name, row]) => ({
      label: name,
      detail: [...row.codes.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([code, count]) => `${code}: ${count}`)
        .join(" · "),
      seconds: row.count,
      driver: name,
    }));
}

function parsePodText(text: string, fileName: string, weekHint?: string | null): ParsedPerformanceWeekFile {
  const week = weekLabelFrom(weekHint || fileName || text);
  const tableItems = parsePodTable(text);
  if (tableItems.length) {
    return {
      kind: "pod",
      week: week.week,
      weekLabel: week.weekLabel,
      summary: summarize("pod", week.weekLabel, tableItems, tableItems.reduce((sum, item) => sum + (item.seconds ?? 0), 0)),
      items: tableItems.slice(0, 400),
    };
  }
  const reasons = [
    "Blurry Photo",
    "Package In Car",
    "No Package Detected",
    "Package Not Clearly Visible",
    "Photo Too Dark",
    "Photo Too Close",
    "Person In Photo",
    "Wrong Address",
  ];
  const byDriver = new Map<string, { count: number; codes: Map<string, number> }>();
  let currentDriver = "";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line) continue;
    const named = line.match(/^(?:delivery associate|driver|da)\s*[:\-]\s*(.+)$/i);
    if (named?.[1]) {
      currentDriver = named[1].trim();
      continue;
    }
    const reason = reasons.find((item) => line.toLowerCase().includes(item.toLowerCase()));
    if (!reason) continue;
    const nameFromLine = line.replace(new RegExp(reason, "ig"), "").replace(/[:\-]/g, " ").trim();
    const name = currentDriver || (nameFromLine.length > 2 && nameFromLine.length < 60 ? nameFromLine : "");
    if (!name) continue;
    const current = byDriver.get(name) ?? { count: 0, codes: new Map<string, number>() };
    current.count += 1;
    current.codes.set(reason, (current.codes.get(reason) ?? 0) + 1);
    byDriver.set(name, current);
  }
  const items = [...byDriver.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .map(([name, row]) => ({
      label: name,
      detail: [...row.codes.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([code, count]) => `${code}: ${count}`)
        .join(" · "),
      seconds: row.count,
      driver: name,
    }));
  return {
    kind: "pod",
    week: week.week,
    weekLabel: week.weekLabel,
    summary: summarize("pod", week.weekLabel, items, items.reduce((sum, item) => sum + (item.seconds ?? 0), 0)),
    items: items.slice(0, 400),
  };
}

export async function tableTextFromPerformanceFile(fileName: string, data: Buffer): Promise<string> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf") || data.subarray(0, 4).toString() === "%PDF") {
    const extracted = await extractText(new Uint8Array(data), { mergePages: true });
    return String(extracted.text || "").replace(/\u00a0/g, " ").trim();
  }
  if (lower.endsWith(".xlsx") || (data[0] === 0x50 && data[1] === 0x4b)) {
    const workbook = new Workbook();
    await workbook.xlsx.load(data as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new Error("This Amazon performance file is empty.");
    const lines: string[] = [];
    sheet.eachRow((row) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (item) => {
        const value = item.value;
        const text =
          value == null
            ? ""
            : typeof value === "object" && "text" in value && typeof value.text === "string"
              ? value.text
              : String(value);
        cells.push(`"${text.replace(/"/g, '""')}"`);
      });
      if (cells.some((cell) => cell !== '""')) lines.push(cells.join(","));
    });
    return lines.join("\n");
  }
  return data.toString("utf8");
}

export function readPerformanceWeekFile(
  fileName: string,
  text: string,
  weekHint?: string | null
): ParsedPerformanceWeekFile {
  const kind = detectPerformanceWeekFile(fileName, text);
  if (!kind) throw new Error("This is not an Amazon weekly performance file.");

  if (kind === "pod" && !text.includes(",")) {
    return parsePodText(text, fileName, weekHint);
  }

  const table = parseTable(text, kind !== "drivers" && kind !== "rts");

  if (kind === "drivers") {
    const week = weekLabelFrom(
      cell(table.rows[0] ?? [], table.headers, "week") || weekHint || fileName
    );
    const items: AmazonImportItem[] = [];
    for (const row of table.rows) {
      const name = driverName(row, table.headers);
      if (!name) continue;
      const scoreText = cell(row, table.headers, "overallscore");
      const score = Number(scoreText);
      items.push({
        label: name,
        detail: cell(row, table.headers, "overallstanding") || null,
        seconds: Number.isFinite(score) ? score : null,
        driver: name,
        safetyStanding: groupStanding(row, table.headers, [
          "ficotier",
          "speedingeventratetier",
          "seatbeltoffratetier",
          "distractionsratetier",
          "signsignalviolationsratetier",
          "followingdistanceratetier",
        ]),
        qualityStanding: groupStanding(row, table.headers, [
          "starratingtier",
          "cdfdpmotier",
          "cedtier",
          "deliverycompletiondpmotier",
          "dsbdpmotier",
          "podtier",
          "psbtier",
        ]),
      });
    }
    if (items.length === 0) throw new Error("No drivers were found in the weekly scorecard file.");
    return {
      kind,
      week: week.week,
      weekLabel: week.weekLabel,
      summary: summarize(kind, week.weekLabel, items, items.length),
      items: items.slice(0, 400),
    };
  }

  const week = weekLabelFrom(weekHint || fileName);
  if (kind === "rts") {
    const items = aggregateByDriver(
      table.rows,
      table.headers,
      ["daselectedrtscode", "rtscode", "reason"],
      "No RTS code selected"
    );
    if (items.length === 0) throw new Error("No drivers were found in the RTS file.");
    return {
      kind,
      week: week.week,
      weekLabel: week.weekLabel,
      summary: summarize(kind, week.weekLabel, items, table.rows.length),
      items: items.slice(0, 400),
    };
  }

  if (kind === "concessions") {
    const concessionItems = aggregateFlags(table.rows, table.headers, concessionReasons);
    const dsbRows = table.rows.filter((row) => isDsbRow(row, table.headers));
    const dsbItems = aggregateFlags(dsbRows, table.headers, (row, headers) => {
      const reasons = dsbReasons(row, headers);
      return reasons.length ? reasons : ["DSB"];
    });
    return {
      kind: "concessions",
      week: week.week,
      weekLabel: week.weekLabel,
      summary: summarize("concessions", week.weekLabel, concessionItems, table.rows.length),
      items: concessionItems.slice(0, 400),
      extra: {
        kind: "dsb",
        week: week.week,
        weekLabel: week.weekLabel,
        summary: summarize("dsb", week.weekLabel, dsbItems, dsbRows.length),
        items: dsbItems.slice(0, 400),
      },
    };
  }

  const reasonKeys =
    kind === "pod"
      ? ["rejectreason", "podrejectreason", "reason", "category"]
      : ["eventtype", "alerttype", "violation", "reason", "category", "metrictype"];
  const items =
    kind === "feedback"
      ? aggregateFeedback(table.rows, table.headers)
      : aggregateByDriver(table.rows, table.headers, reasonKeys, kind === "pod" ? "POD reject" : "Safety event");
  return {
    kind,
    week: week.week,
    weekLabel: week.weekLabel,
    summary: summarize(kind, week.weekLabel, items, table.rows.length),
    items: items.slice(0, 400),
  };
}
