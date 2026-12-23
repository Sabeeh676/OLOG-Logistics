import { createDefaultHrStaffing } from "@/lib/ops-settings/hr-defaults";
import { createDefaultAiAssistant } from "@/lib/ops-settings/ai-assistant-defaults";
import { createDefaultMessaging } from "@/lib/ops-settings/messaging-defaults";
import { createDefaultNotifications } from "@/lib/ops-settings/notifications-defaults";
import { createDefaultEnabledSyncJobs } from "@/lib/ops-settings/plugin-sync-jobs";
import { DRIVEIQ_DAILY_SYNC_SHELL } from "@/lib/ops-settings/driveiq-daily-sync-preset";
import { createDefaultAutomatedPosts } from "@/lib/ops-settings/automated-posts-defaults";
import { createDefaultDispatchAssistant } from "@/lib/ops-settings/dispatch-assistant-defaults";
import { createDefaultPerformanceCoaching } from "@/lib/ops-settings/performance-coaching-defaults";
import type { OpsSettings } from "@/lib/ops-settings/types";

export const VEHICLE_CLASSES = [
  "Box Truck",
  "Step Van",
  "EDV",
  "CDV",
  "Extra Large",
  "Large",
  "Standard",
] as const;

export const DEFAULT_ROUTE_SERVICE_TYPE_RULES = [
  { match: "box truck", vehicleClass: "Box Truck" },
  { match: "step van", vehicleClass: "Step Van" },
  { match: "edv", vehicleClass: "EDV" },
  { match: "electric", vehicleClass: "EDV" },
  { match: "custom delivery", vehicleClass: "CDV" },
  { match: "cdv", vehicleClass: "CDV" },
  { match: "extra large", vehicleClass: "Extra Large" },
  { match: "large", vehicleClass: "Large" },
] as const;

export const DEFAULT_VEHICLE_TYPE_RULES = [
  { match: "BOX_TRUCK", vehicleClass: "Box Truck" },
  { match: "BOX TRUCK", vehicleClass: "Box Truck" },
  { match: "STEP_VAN", vehicleClass: "Step Van" },
  { match: "EDV", vehicleClass: "EDV" },
  { match: "ELECTRIC", vehicleClass: "EDV" },
  { match: "CUSTOM_DELIVERY", vehicleClass: "CDV" },
  { match: "CDV", vehicleClass: "CDV" },
  { match: "EXTRA_LARGE", vehicleClass: "Extra Large" },
  { match: "LARGE", vehicleClass: "Large" },
  { match: "STANDARD", vehicleClass: "Standard" },
] as const;

export function createDefaultOpsSettings(): OpsSettings {
  return {
    companyTimezone: "America/New_York",
    stations: [
      {
        id: "station-wny2",
        code: "WNY2",
        name: "Bath, NY",
        timezone: "company_default",
      },
    ],
    waves: [
      {
        id: "wave-1",
        label: "Wave 1",
        timeIn: "11:45",
        timeOut: "21:25",
        stationCode: "WNY2",
      },
      {
        id: "wave-2",
        label: "Wave 2",
        timeIn: "12:25",
        timeOut: "22:25",
        stationCode: "WNY2",
      },
    ],
    amazon: {
      companyId: "",
      dspCode: "",
      performanceUrl: "",
      confirmed: false,
    },
    dailySync: {
      ...DRIVEIQ_DAILY_SYNC_SHELL,
      enabledJobs: createDefaultEnabledSyncJobs(),
    },
    incidents: {
      requireSameDay: true,
      formExpiresHours: 72,
    },
    vans: {
      autoProposeOnImport: true,
      excludeGrounded: true,
      routeServiceTypeRules: DEFAULT_ROUTE_SERVICE_TYPE_RULES.map((rule, index) => ({
        id: `rst-${index}`,
        ...rule,
      })),
      vehicleTypeRules: DEFAULT_VEHICLE_TYPE_RULES.map((rule, index) => ({
        id: `vt-${index}`,
        ...rule,
      })),
      ownershipPriority: [
        "Amazon Leased",
        "Amazon Owned",
        "Rental",
        "Self Owned",
      ],
      brandPriority: ["FORD", "RAM", "FREIGHTLINER", "RIVIAN", "CHEVY"],
      affinityLearning: {
        enabled: false,
        halfLifeDays: 14,
        minObservations: 3,
        rankedVansPerDriver: 3,
        lookbackDays: 60,
      },
      dvicMinSecondsDefault: 90,
      dvicMinSecondsByClass: {},
    },
    taskCategories: [
      {
        id: "task-safety",
        name: "Safety",
        icon: "shield",
        color: "#3b82f6",
        driverApp: true,
        active: true,
      },
      {
        id: "task-benefits",
        name: "Benefits",
        icon: "heart",
        color: "#ec4899",
        driverApp: true,
        active: true,
      },
      {
        id: "task-401k",
        name: "401k",
        icon: "wallet",
        color: "#0d9488",
        driverApp: true,
        active: true,
      },
      {
        id: "task-timecards",
        name: "Timecards",
        icon: "clock",
        color: "#1e3a5f",
        driverApp: true,
        active: true,
      },
      {
        id: "task-other",
        name: "Other",
        icon: "clipboard",
        color: "#6b7280",
        driverApp: true,
        active: true,
      },
    ],
    checklist: {
      preShift: [
        {
          id: "pre-dolly",
          prompt: "Dolly available?",
          icon: "dolly",
          goodAnswer: "yes",
          active: true,
        },
        {
          id: "pre-bottles",
          prompt: "Van has pee bottles?",
          icon: "bottle",
          goodAnswer: "no",
          active: true,
        },
        {
          id: "pre-cel",
          prompt: "Check engine light?",
          icon: "engine",
          goodAnswer: "no",
          active: true,
        },
        {
          id: "pre-door",
          prompt: "Sliding door good?",
          icon: "door",
          goodAnswer: "yes",
          active: true,
        },
        {
          id: "pre-ac",
          prompt: "AC / Heat good?",
          icon: "climate",
          goodAnswer: "yes",
          active: true,
        },
      ],
      postShift: [
        {
          id: "post-sweep",
          prompt: "Van swept and trash removed?",
          icon: "broom",
          goodAnswer: "yes",
          active: true,
        },
        {
          id: "post-packages",
          prompt: "Packages left in the van?",
          icon: "package",
          goodAnswer: "no",
          active: true,
        },
        {
          id: "post-damage",
          prompt: "New damage since pre-shift?",
          icon: "damage",
          goodAnswer: "no",
          active: true,
        },
        {
          id: "post-fuel",
          prompt: "Fuel / charge above 1/4?",
          icon: "fuel",
          goodAnswer: "yes",
          active: true,
        },
        {
          id: "post-lock",
          prompt: "Windows closed and van locked?",
          icon: "lock",
          goodAnswer: "yes",
          active: true,
        },
      ],
    },
    setupReviewed: {
      performanceThresholds: false,
      documentSettings: false,
    },
    hrStaffing: createDefaultHrStaffing(),
    uniforms: {
      items: [],
      kits: [],
    },
    schedulingRules: {
      minRestEnabled: true,
      minRestHours: 10,
      maxConsecutiveDaysEnabled: true,
      maxConsecutiveDays: 6,
      maxHoursEnabled: true,
      maxHoursPerDay: 14,
      maxHoursPerWeek: 60,
      overrides: [],
    },
    dashboard: {
      selectedStationCode: "WNY2",
      stations: {
        WNY2: {
          brandedBonusEnabled: false,
          rateCardNote: null,
          rateCardConfirmed: false,
          rateCardFileName: null,
          rateCardStoragePath: null,
        },
      },
      otherCosts: [],
      financialTilesByUserId: {},
    },
    performanceCoaching: createDefaultPerformanceCoaching(),
    dispatchAssistant: createDefaultDispatchAssistant(),
    automatedPosts: createDefaultAutomatedPosts(),
    aiAssistant: createDefaultAiAssistant(),
    messaging: createDefaultMessaging(),
    notifications: createDefaultNotifications(),
  };
}