import type {
  AutomatedPostChampionDayTheme,
  AutomatedPostsSettings,
  AutomatedPostTypeSchedule,
} from "@/lib/ops-settings/types";

export const AUTOMATED_POST_VOICE_MAX = 300;

export const WEEKDAY_LABELS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const CHAMPION_DAY_THEME_OPTIONS: Array<{
  value: AutomatedPostChampionDayTheme;
  label: string;
}> = [
  { value: "no_post", label: "No post" },
  { value: "customer_satisfaction", label: "Customer satisfaction" },
  { value: "delivery_success_behaviors", label: "Delivery success behaviors" },
  { value: "safety", label: "Safety" },
  { value: "delivery_completion", label: "Delivery completion" },
  { value: "photo_on_delivery", label: "Photo on delivery" },
];

export const DEFAULT_PAGE_OPTIONS = [
  { value: "pick_when_approving", label: "Pick when approving" },
  { value: "company_default", label: "Company default page" },
] as const;

function defaultSchedule(draftOnWeekday: WeekdayIndex): AutomatedPostTypeSchedule {
  return {
    enabled: true,
    draftOnWeekday,
    draftsAppearAt: "06:00",
    defaultPage: "pick_when_approving",
  };
}

export function createDefaultAutomatedPosts(): AutomatedPostsSettings {
  return {
    voice: "Warm, upbeat and a little fun. Plain words, no corporate speak.",
    birthdaysThisWeek: defaultSchedule(1),
    dailyChampions: {
      ...defaultSchedule(1),
      championDayByWeekday: {
        "0": "no_post",
        "1": "customer_satisfaction",
        "2": "delivery_success_behaviors",
        "3": "safety",
        "4": "delivery_completion",
        "5": "photo_on_delivery",
        "6": "no_post",
      },
      minDaysWorkedLast4Weeks: 16,
    },
    stationPageByStationCode: {},
  };
}