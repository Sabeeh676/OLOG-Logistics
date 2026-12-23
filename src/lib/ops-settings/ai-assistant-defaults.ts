import type { AiAssistantCapabilityId, AiAssistantSettings } from "@/lib/ops-settings/types";

export const AI_ASSISTANT_METRIC_OPTIONS = [
  { value: "not_set", label: "Not set — the assistant will ask once" },
  { value: "overall_performance", label: "Overall performance" },
  { value: "dcr", label: "Delivery completion rate" },
  { value: "dsb", label: "Delivery success behaviors" },
  { value: "pod", label: "Photo on delivery" },
  { value: "safety", label: "Safety (Netradyne)" },
  { value: "customer_feedback", label: "Customer feedback" },
] as const;

export const AI_ASSISTANT_LOOKBACK_OPTIONS = [
  { value: "platform_default_90", label: "Platform default (90 days)" },
  { value: "30", label: "30 days" },
  { value: "60", label: "60 days" },
  { value: "90", label: "90 days" },
  { value: "180", label: "180 days" },
  { value: "365", label: "365 days" },
] as const;

export type AiAssistantCapabilityGroup = {
  title: string;
  ids: AiAssistantCapabilityId[];
};

export const AI_ASSISTANT_CAPABILITY_META: Record<
  AiAssistantCapabilityId,
  { label: string }
> = {
  roster: { label: "Roster" },
  performance: { label: "Performance" },
  coaching: { label: "Coaching" },
  scorecard_trends: { label: "Scorecard trends" },
  quality_dsb: { label: "Quality (DSB)" },
  driver_risk: { label: "Driver risk" },
  driver_360: { label: "Driver 360" },
  training: { label: "Training" },
  schedule_coverage: { label: "Schedule coverage" },
  member_schedule: { label: "Member schedule" },
  call_offs: { label: "Call-offs" },
  time_off_requests: { label: "Time-off requests" },
  dispatch_history: { label: "Dispatch history" },
  demand_forecast: { label: "Demand forecast" },
  compliance_rules: { label: "Compliance rules" },
  compliance_overrides: { label: "Compliance overrides" },
  documents: { label: "Documents" },
  vehicles: { label: "Vehicles" },
  incidents: { label: "Incidents" },
  pay_rates: { label: "Pay rates" },
  station_health: { label: "Station health" },
};

export const AI_ASSISTANT_CAPABILITY_GROUPS: AiAssistantCapabilityGroup[] = [
  {
    title: "People & performance",
    ids: [
      "roster",
      "performance",
      "coaching",
      "scorecard_trends",
      "quality_dsb",
      "driver_risk",
      "driver_360",
      "training",
    ],
  },
  {
    title: "Scheduling & operations",
    ids: [
      "schedule_coverage",
      "member_schedule",
      "call_offs",
      "time_off_requests",
      "dispatch_history",
      "demand_forecast",
    ],
  },
  {
    title: "Compliance & documents",
    ids: ["compliance_rules", "compliance_overrides", "documents"],
  },
  {
    title: "Fleet & finance",
    ids: ["vehicles", "incidents", "pay_rates", "station_health"],
  },
];

function defaultCapabilities(): Record<AiAssistantCapabilityId, boolean> {
  const caps = {} as Record<AiAssistantCapabilityId, boolean>;
  for (const group of AI_ASSISTANT_CAPABILITY_GROUPS) {
    for (const id of group.ids) {
      caps[id] = true;
    }
  }
  return caps;
}

export function createDefaultAiAssistant(): AiAssistantSettings {
  return {
    defaultPerformanceMetric: "not_set",
    defaultLookbackWindow: "platform_default_90",
    capabilities: defaultCapabilities(),
  };
}