import type {
  AmazonPerformanceMetric,
  AmazonPerformanceParseResult,
} from "@/lib/amazon-performance/types";

const STANDING_PATTERN = "Fantastic\\+|Fantastic|Great|Fair|Poor|Good|No Data";

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function matchStandingAfterLabel(text: string, label: string): string | null {
  const regex = new RegExp(
    `${label}[\\s\\S]{0,160}?(${STANDING_PATTERN})`,
    "i"
  );
  const match = text.match(regex);
  return match?.[1] ? collapseWhitespace(match[1]) : null;
}

function matchScoreAfterLabel(text: string, label: string): number | null {
  const regex = new RegExp(`${label}[\\s\\S]{0,120}?(\\d+(?:\\.\\d+)?)`, "i");
  const match = text.match(regex);
  if (!match?.[1]) return null;
  const score = Number.parseFloat(match[1]);
  return Number.isFinite(score) ? score : null;
}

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
