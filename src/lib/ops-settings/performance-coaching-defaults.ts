import { createDefaultAutoCoaching } from "@/lib/ops-settings/auto-coaching-defaults";
import { createDefaultCoachingVideos } from "@/lib/ops-settings/coaching-videos-defaults";
import { createDefaultPointsSystem } from "@/lib/ops-settings/points-system-defaults";
import { createDefaultSeverityLevels } from "@/lib/ops-settings/severity-levels-defaults";
import type { PerformanceCoachingSettings } from "@/lib/ops-settings/types";

export function createDefaultPerformanceCoaching(): PerformanceCoachingSettings {
  return {
    dispatchStatuses: [
      {
        id: "on-route",
        label: "On route",
        tagLabel: "On route",
        tagTone: "green",
        archived: false,
        isClassroom: false,
      },
      {
        id: "attendance",
        label: "Attendance",
        tagLabel: "Attendance",
        tagTone: "amber",
        archived: false,
        isClassroom: false,
      },
      {
        id: "sent-home",
        label: "Sent home",
        tagLabel: "Sent home",
        tagTone: "red",
        archived: false,
        isClassroom: false,
      },
      {
        id: "vto",
        label: "VTO",
        tagLabel: "VTO",
        tagTone: "blue",
        archived: false,
        isClassroom: false,
      },
      {
        id: "route-reductions",
        label: "Route Reductions",
        tagLabel: "Route Reductions",
        tagTone: "green",
        archived: false,
        isClassroom: false,
      },
      {
        id: "classroom",
        label: "Classroom",
        tagLabel: "Classroom",
        tagTone: "teal",
        archived: false,
        isClassroom: true,
      },
    ],
    coachingEmailCc: "",
    timecardRules: {
      returnGraceMinutes: 30,
      clockInEarlyMinutes: 15,
      clockInLateMinutes: 60,
      clockOutLateMinutes: 30,
      mealChecksEnabled: true,
      mealRequiredAfterHours: 4,
    },
    employeeReminders: {
      clockOutReminderEnabled: false,
      reminderTime: "22:00",
      nextDayTextEnabled: false,
      clockOutReminderEn:
        "Hi {first_name}, remember to clock out for the day. - {company}",
      clockOutReminderEs:
        "Hola {first_name}, recuerda marcar tu salida del dia. - {company}",
      nextDayTextEn:
        "Hi {first_name}, you forgot to clock out. Please fix your clock-out in ADP as soon as possible. - {company}",
      nextDayTextEs:
        "Hola {first_name}, olvidaste marcar tu salida. Corrige tu salida en ADP lo antes posible. - {company}",
      missingPunchEs:
        "Tu hoja de tiempo de ADP del {date} no tiene tu {punch}. Envia el registro faltante en ADP lo antes posible.",
    },
    textConsentByEmployeeId: {},
    autoCoaching: createDefaultAutoCoaching(),
    severityLevels: createDefaultSeverityLevels(),
    coachingVideos: createDefaultCoachingVideos(),
    pointsSystem: createDefaultPointsSystem(),
  };
}