import type {
  AmazonPerformanceMetric,
  AmazonPerformanceParseResult,
} from "@/lib/amazon-performance/types";

const STANDING_PATTERN = "Fantastic\\+|Fantastic|Great|Fair|Poor|Good|No Data|Compliant";

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Station cards sit above the per-driver table. Numbers below that table belong to one driver. */
function stationLines(text: string): string[] {
  const cut = text.search(/\bDA Weekly Overview\b|\bDelivery Associate\b/i);
  const station = cut > 200 ? text.slice(0, cut) : text;
  return station
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function readStationMetric(
  text: string,
  pattern: string
): { standing: string | null; score: number | null } {
  const lines = stationLines(text);
  const regex = new RegExp(pattern, "i");
  const index = lines.findIndex((line) => regex.test(line));
  if (index < 0) return { standing: null, score: null };

  const window = lines.slice(index + 1, index + 4);
  const standingLine = window.find((line) =>
    new RegExp(`^(?:${STANDING_PATTERN})$`, "i").test(line)
  );
  const numberLine = window.find((line) => /^\d+(?:\.\d+)?%?$/.test(line));
  const score = numberLine ? Number.parseFloat(numberLine.replace("%", "")) : null;

  return {
    standing: standingLine ? collapseWhitespace(standingLine) : null,
    score: score != null && Number.isFinite(score) ? score : null,
  };
}

function matchStandingAfterLabel(text: string, label: string): string | null {
  return readStationMetric(text, `^${label}$`).standing;
}

function matchScoreAfterLabel(text: string, label: string): number | null {
  return readStationMetric(text, `^${label}$`).score;
}

export const SCORECARD_LINES: Array<{
  key: string;
  label: string;
  group: "Safety" | "Delivery" | "Reliability" | "Netradyne";
  pattern: string;
}> = [
  { key: "fico", label: "FICO", group: "Safety", pattern: "^FICO$" },
  { key: "seatbelt", label: "Seatbelt-off rate", group: "Safety", pattern: "^Seatbelt-Off Rate$" },
  { key: "speeding", label: "Speeding", group: "Safety", pattern: "^Speeding Event Rate$" },
  { key: "following", label: "Following distance", group: "Safety", pattern: "^Following Distance Rate$" },
  { key: "sign", label: "Sign / signal", group: "Safety", pattern: "^Sign/Signal Violations$" },
  { key: "distraction", label: "Distractions", group: "Safety", pattern: "^Distractions Rate$" },
  { key: "dcr", label: "Delivery completion DPMO", group: "Delivery", pattern: "^Delivery Completion DPMO$" },
  { key: "pod", label: "Photo on delivery", group: "Delivery", pattern: "^POD Acceptance Rate$" },
  { key: "cdf", label: "Customer feedback DPMO", group: "Delivery", pattern: "^Customer Delivery Feedback \\(CDF DPMO\\)$" },
  { key: "escalation", label: "Customer escalation DPMO", group: "Delivery", pattern: "^Customer Escalation Defect DPMO$" },
  { key: "concessions", label: "Concessions", group: "Delivery", pattern: "^Concessions$" },
  { key: "dsb", label: "Delivery success behaviors", group: "Delivery", pattern: "^Delivery Success Behaviors$" },
  { key: "fleetExecution", label: "Fleet execution", group: "Reliability", pattern: "^Fleet Execution$" },
  { key: "tenured", label: "Tenured workforce", group: "Reliability", pattern: "^Tenured Workforce$" },
  { key: "netradyne", label: "Netradyne", group: "Netradyne", pattern: "^Netradyne$" },
];

function toWeekKey(label: string | null, fallbackDate: Date): string {
  if (!label) {
    return `imported-${fallbackDate.toISOString().slice(0, 10)}`;
  }
  return collapseWhitespace(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function parseWeekRange(text: string): {
  weekLabel: string | null;
  weekStart: string | null;
  weekEnd: string | null;
} {
  const labeled = text.match(
    /Week\s+\d+[^.\n]{0,80}?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[^\n]{0,40}/i
  );
  if (labeled) {
    return {
      weekLabel: collapseWhitespace(labeled[0]),
      weekStart: null,
      weekEnd: null,
    };
  }

  const weekOnly = text.match(/Week\s+\d+/i);
  return {
    weekLabel: weekOnly ? collapseWhitespace(weekOnly[0]) : null,
    weekStart: null,
    weekEnd: null,
  };
}

export function parseAmazonPerformanceText(
  rawText: string,
  importedAt = new Date()
): AmazonPerformanceParseResult {
  const text = rawText.replace(/\u00a0/g, " ");
  const week = parseWeekRange(text);

  const overallScore = matchScoreAfterLabel(text, "Overall Standing");
  const overallStanding = matchStandingAfterLabel(text, "Overall Standing");
  const safetyStanding = matchStandingAfterLabel(text, "Safety and Compliance");
  const qualityStanding = matchStandingAfterLabel(text, "Quality");
  const reliabilityStanding = matchStandingAfterLabel(
    text,
    "Service Reliability"
  );

  const metrics: AmazonPerformanceMetric[] = [
    {
      key: "overall",
      label: "Overall Standing",
      standing: overallStanding,
      score: overallScore,
    },
    {
      key: "safety",
      label: "Safety and Compliance",
      standing: safetyStanding,
      score: matchScoreAfterLabel(text, "Safety and Compliance"),
    },
    {
      key: "quality",
      label: "Quality",
      standing: qualityStanding,
      score: matchScoreAfterLabel(text, "Quality"),
    },
    {
      key: "reliability",
      label: "Service Reliability",
      standing: reliabilityStanding,
      score: matchScoreAfterLabel(text, "Service Reliability"),
    },
    ...SCORECARD_LINES.map((line) => {
      const metric = readStationMetric(text, line.pattern);
      return {
        key: line.key,
        label: line.label,
        standing: metric.standing,
        score: metric.score,
      };
    }),
  ];

  return {
    weekKey: toWeekKey(week.weekLabel, importedAt),
    weekLabel: week.weekLabel,
    weekStart: week.weekStart,
    weekEnd: week.weekEnd,
    overallScore,
    overallStanding,
    safetyStanding,
    qualityStanding,
    reliabilityStanding,
    metrics,
  };
}

export function isLikelyAmazonLogisticsUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "logistics.amazon.com" || host.endsWith(".logistics.amazon.com");
  } catch {
    return false;
  }
}
