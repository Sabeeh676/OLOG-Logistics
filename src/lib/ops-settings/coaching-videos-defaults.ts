import type {
  CoachingVideoGroupId,
  CoachingVideoSlotRecord,
  CoachingVideosSettings,
} from "@/lib/ops-settings/types";

const GROUP_LABELS: Record<CoachingVideoGroupId, string> = {
  pod: "POD — Proof of delivery",
  dsb: "DSB — Delivery Success",
  netradyne: "Safety — Netradyne",
  "customer-feedback": "Customer Feedback",
  dcr: "DCR — Delivery Completion",
  dvic: "DVIC — Vehicle Inspection",
  other: "Other",
};

export function coachingVideoGroupLabel(groupId: CoachingVideoGroupId): string {
  return GROUP_LABELS[groupId];
}

function slot(
  id: string,
  groupId: CoachingVideoGroupId,
  label: string
): CoachingVideoSlotRecord {
  return {
    id,
    groupId,
    label,
    builtIn: true,
    archived: false,
    autoMatchReason: null,
    enFileName: null,
    enStoragePath: null,
    esFileName: null,
    esStoragePath: null,
  };
}

export function createDefaultCoachingVideoSlots(): CoachingVideoSlotRecord[] {
  return [
    ...[
      "Blurry photo",
      "Human in the picture",
      "No package detected",
      "Package in car",
      "Package in hand",
      "Package not clearly visible",
      "Package too close",
      "Photo too dark",
      "Other POD reject",
    ].map((label, index) =>
      slot(`pod-${index}`, "pod", label)
    ),
    ...[
      "Mishandled package",
      "Unprofessional",
      "Didn't follow instructions",
      "Wrong address",
      "Never received",
      "Wrong item",
    ].map((label, index) =>
      slot(`cf-${index}`, "customer-feedback", label)
    ),
    ...[
      "Simultaneous deliveries",
      "Delivered over 50 m",
      "Incorrect scan — attended",
      "Incorrect scan — unattended",
      "No POD on delivery",
      "Scanned — not delivered — not returned",
    ].map((label, index) => slot(`dsb-${index}`, "dsb", label)),
    slot("dcr-0", "dcr", "DCR — Delivery completion"),
    slot("dvic-0", "dvic", "DVIC — Vehicle inspection"),
    ...[
      "Speeding",
      "Distraction",
      "Following distance",
      "Sign / signal violation",
      "Seatbelt off",
    ].map((label, index) => slot(`netradyne-${index}`, "netradyne", label)),
  ];
}

/** Display order on Coaching videos (matches DriveIQ). */
export const COACHING_VIDEO_GROUP_ORDER: CoachingVideoGroupId[] = [
  "pod",
  "dsb",
  "netradyne",
  "customer-feedback",
  "dcr",
  "dvic",
  "other",
];

export function createDefaultCoachingVideos(): CoachingVideosSettings {
  return {
    requireAcknowledgeAndWatch: false,
    hardBlockAfter48Hours: false,
    slots: createDefaultCoachingVideoSlots(),
  };
}