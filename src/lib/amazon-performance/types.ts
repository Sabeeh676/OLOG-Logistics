export type AmazonPerformanceMetric = {
  key: string;
  label: string;
  standing: string | null;
  score: number | null;
};

export type AmazonPerformanceSnapshotRecord = {
  id: string;
  tenantId: string;
  weekKey: string;
  weekLabel: string | null;
  weekStart: string | null;
  weekEnd: string | null;
  overallScore: number | null;
  overallStanding: string | null;
  safetyStanding: string | null;
  qualityStanding: string | null;
  reliabilityStanding: string | null;
  metrics: AmazonPerformanceMetric[];
  sourceUrl: string;
  pageTitle: string | null;
  importedAt: string;
  importedByName: string | null;
};

export type AmazonPerformanceParseResult = {
  weekKey: string;
  weekLabel: string | null;
  weekStart: string | null;
  weekEnd: string | null;
  overallScore: number | null;
  overallStanding: string | null;
  safetyStanding: string | null;
  qualityStanding: string | null;
  reliabilityStanding: string | null;
  metrics: AmazonPerformanceMetric[];
};
