import { createDefaultOpsSettings } from "@/lib/ops-settings/defaults";
import { mergeNotificationEvents } from "@/lib/ops-settings/notifications-defaults";
import { mergeEnabledSyncJobs } from "@/lib/ops-settings/plugin-sync-jobs";
import type { OpsSettings } from "@/lib/ops-settings/types";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function deepMergeOps(base: OpsSettings, patch: Record<string, unknown>): OpsSettings {
  const next: OpsSettings = structuredClone(base);

  if (typeof patch.companyTimezone === "string") {
    next.companyTimezone = patch.companyTimezone;
  }
  if (Array.isArray(patch.stations)) {
    next.stations = patch.stations as OpsSettings["stations"];
  }
  if (Array.isArray(patch.waves)) {
    next.waves = patch.waves as OpsSettings["waves"];
  }
  if (isObject(patch.amazon)) {
    next.amazon = { ...next.amazon, ...patch.amazon } as OpsSettings["amazon"];
  }
  if (isObject(patch.dailySync)) {
    const daily = patch.dailySync as Record<string, unknown>;
    next.dailySync = {
      ...next.dailySync,
      ...daily,
      enabledJobs: isObject(daily.enabledJobs)
        ? mergeEnabledSyncJobs(next.dailySync.enabledJobs ?? {}, daily.enabledJobs as Record<string, unknown>)
        : next.dailySync.enabledJobs,
    } as OpsSettings["dailySync"];
  }
  if (isObject(patch.incidents)) {
    next.incidents = { ...next.incidents, ...patch.incidents } as OpsSettings["incidents"];
  }
  if (isObject(patch.vans)) {
    const vans = patch.vans as Record<string, unknown>;
    next.vans = {
      ...next.vans,
      ...vans,
      affinityLearning: isObject(vans.affinityLearning)
        ? { ...next.vans.affinityLearning, ...vans.affinityLearning }
        : next.vans.affinityLearning,
      dvicMinSecondsByClass: isObject(vans.dvicMinSecondsByClass)
        ? (vans.dvicMinSecondsByClass as Record<string, number>)
        : next.vans.dvicMinSecondsByClass,
    } as OpsSettings["vans"];
  }
  if (Array.isArray(patch.taskCategories)) {
    next.taskCategories = patch.taskCategories as OpsSettings["taskCategories"];
  }
  if (isObject(patch.checklist)) {
    const checklist = patch.checklist as Record<string, unknown>;
    if (Array.isArray(checklist.preShift)) {
      next.checklist.preShift = checklist.preShift as OpsSettings["checklist"]["preShift"];
    }
    if (Array.isArray(checklist.postShift)) {
      next.checklist.postShift = checklist.postShift as OpsSettings["checklist"]["postShift"];
    }
  }
  if (isObject(patch.setupReviewed)) {
    next.setupReviewed = {
      ...next.setupReviewed,
      ...patch.setupReviewed,
    } as OpsSettings["setupReviewed"];
  }
  if (isObject(patch.hrStaffing)) {
    const hr = patch.hrStaffing as Record<string, unknown>;
    next.hrStaffing = {
      ...next.hrStaffing,
      ...hr,
      timeOff: isObject(hr.timeOff)
        ? { ...next.hrStaffing.timeOff, ...hr.timeOff }
        : next.hrStaffing.timeOff,
      openShiftsVto: isObject(hr.openShiftsVto)
        ? { ...next.hrStaffing.openShiftsVto, ...hr.openShiftsVto }
        : next.hrStaffing.openShiftsVto,
      staffingSurge: isObject(hr.staffingSurge)
        ? { ...next.hrStaffing.staffingSurge, ...hr.staffingSurge }
        : next.hrStaffing.staffingSurge,
      mealBreaks: isObject(hr.mealBreaks)
        ? { ...next.hrStaffing.mealBreaks, ...hr.mealBreaks }
        : next.hrStaffing.mealBreaks,
      laborPay: isObject(hr.laborPay)
        ? (() => {
            const laborPayPatch = hr.laborPay as Record<string, unknown>;
            const companyPatch = laborPayPatch.company;
            return {
              ...next.hrStaffing.laborPay,
              ...laborPayPatch,
              company: isObject(companyPatch)
                ? {
                    ...next.hrStaffing.laborPay.company,
                    ...companyPatch,
                  }
                : next.hrStaffing.laborPay.company,
            };
          })()
        : next.hrStaffing.laborPay,
    } as OpsSettings["hrStaffing"];
    if (Array.isArray(hr.routeTypes)) {
      next.hrStaffing.routeTypes = hr.routeTypes as OpsSettings["hrStaffing"]["routeTypes"];
    }
  }
  if (isObject(patch.uniforms)) {
    const uniforms = patch.uniforms as Record<string, unknown>;
    next.uniforms = {
      ...next.uniforms,
      ...(Array.isArray(uniforms.items)
        ? { items: uniforms.items as OpsSettings["uniforms"]["items"] }
        : {}),
      ...(Array.isArray(uniforms.kits)
        ? { kits: uniforms.kits as OpsSettings["uniforms"]["kits"] }
        : {}),
    };
  }
  if (isObject(patch.schedulingRules)) {
    next.schedulingRules = {
      ...next.schedulingRules,
      ...patch.schedulingRules,
    } as OpsSettings["schedulingRules"];
    const sr = patch.schedulingRules as Record<string, unknown>;
    if (Array.isArray(sr.overrides)) {
      next.schedulingRules.overrides = sr.overrides as OpsSettings["schedulingRules"]["overrides"];
    }
  }
  if (isObject(patch.dashboard)) {
    const dash = patch.dashboard as Record<string, unknown>;
    next.dashboard = {
      ...next.dashboard,
      ...dash,
      stations: isObject(dash.stations)
        ? { ...next.dashboard.stations, ...dash.stations }
        : next.dashboard.stations,
      otherCosts: Array.isArray(dash.otherCosts)
        ? (dash.otherCosts as OpsSettings["dashboard"]["otherCosts"])
        : next.dashboard.otherCosts,
      financialTilesByUserId: isObject(dash.financialTilesByUserId)
        ? {
            ...next.dashboard.financialTilesByUserId,
            ...dash.financialTilesByUserId,
          }
        : next.dashboard.financialTilesByUserId,
    } as OpsSettings["dashboard"];
  }
  if (isObject(patch.performanceCoaching)) {
    const pc = patch.performanceCoaching as Record<string, unknown>;
    next.performanceCoaching = {
      ...next.performanceCoaching,
      ...pc,
      timecardRules: isObject(pc.timecardRules)
        ? { ...next.performanceCoaching.timecardRules, ...pc.timecardRules }
        : next.performanceCoaching.timecardRules,
      employeeReminders: isObject(pc.employeeReminders)
        ? {
            ...next.performanceCoaching.employeeReminders,
            ...pc.employeeReminders,
          }
        : next.performanceCoaching.employeeReminders,
      dispatchStatuses: Array.isArray(pc.dispatchStatuses)
        ? (pc.dispatchStatuses as OpsSettings["performanceCoaching"]["dispatchStatuses"])
        : next.performanceCoaching.dispatchStatuses,
      textConsentByEmployeeId: isObject(pc.textConsentByEmployeeId)
        ? {
            ...next.performanceCoaching.textConsentByEmployeeId,
            ...pc.textConsentByEmployeeId,
          }
        : next.performanceCoaching.textConsentByEmployeeId,
      autoCoaching: isObject(pc.autoCoaching)
        ? {
            ...next.performanceCoaching.autoCoaching,
            ...pc.autoCoaching,
            types: Array.isArray((pc.autoCoaching as Record<string, unknown>).types)
              ? ((pc.autoCoaching as Record<string, unknown>).types as OpsSettings["performanceCoaching"]["autoCoaching"]["types"])
              : next.performanceCoaching.autoCoaching.types,
          }
        : next.performanceCoaching.autoCoaching,
      severityLevels: Array.isArray(pc.severityLevels)
        ? (pc.severityLevels as OpsSettings["performanceCoaching"]["severityLevels"])
        : next.performanceCoaching.severityLevels,
      coachingVideos: isObject(pc.coachingVideos)
        ? {
            ...next.performanceCoaching.coachingVideos,
            ...pc.coachingVideos,
            slots: Array.isArray((pc.coachingVideos as Record<string, unknown>).slots)
              ? ((pc.coachingVideos as Record<string, unknown>).slots as OpsSettings["performanceCoaching"]["coachingVideos"]["slots"])
              : next.performanceCoaching.coachingVideos.slots,
          }
        : next.performanceCoaching.coachingVideos,
      pointsSystem: isObject(pc.pointsSystem)
        ? mergePointsSystem(next.performanceCoaching.pointsSystem, pc.pointsSystem)
        : next.performanceCoaching.pointsSystem,
    } as OpsSettings["performanceCoaching"];
  }
  if (isObject(patch.dispatchAssistant)) {
    const da = patch.dispatchAssistant as Record<string, unknown>;
    next.dispatchAssistant = {
      ...next.dispatchAssistant,
      ...da,
      dispatchPhoneByStationCode: isObject(da.dispatchPhoneByStationCode)
        ? {
            ...next.dispatchAssistant.dispatchPhoneByStationCode,
            ...da.dispatchPhoneByStationCode,
          }
        : next.dispatchAssistant.dispatchPhoneByStationCode,
      playbook: Array.isArray(da.playbook)
        ? (da.playbook as OpsSettings["dispatchAssistant"]["playbook"])
        : next.dispatchAssistant.playbook,
      messageTemplates: Array.isArray(da.messageTemplates)
        ? (da.messageTemplates as OpsSettings["dispatchAssistant"]["messageTemplates"])
        : next.dispatchAssistant.messageTemplates,
      driverIdMappings: Array.isArray(da.driverIdMappings)
        ? (da.driverIdMappings as OpsSettings["dispatchAssistant"]["driverIdMappings"])
        : next.dispatchAssistant.driverIdMappings,
    } as OpsSettings["dispatchAssistant"];
  }
  if (isObject(patch.automatedPosts)) {
    const ap = patch.automatedPosts as Record<string, unknown>;
    next.automatedPosts = {
      ...next.automatedPosts,
      ...ap,
      birthdaysThisWeek: isObject(ap.birthdaysThisWeek)
        ? { ...next.automatedPosts.birthdaysThisWeek, ...ap.birthdaysThisWeek }
        : next.automatedPosts.birthdaysThisWeek,
      dailyChampions: isObject(ap.dailyChampions)
        ? (() => {
            const dailyPatch = ap.dailyChampions as Record<string, unknown>;
            const weekdayPatch = dailyPatch.championDayByWeekday;
            return {
              ...next.automatedPosts.dailyChampions,
              ...dailyPatch,
              championDayByWeekday: isObject(weekdayPatch)
                ? {
                    ...next.automatedPosts.dailyChampions.championDayByWeekday,
                    ...weekdayPatch,
                  }
                : next.automatedPosts.dailyChampions.championDayByWeekday,
            };
          })()
        : next.automatedPosts.dailyChampions,
      stationPageByStationCode: isObject(ap.stationPageByStationCode)
        ? {
            ...next.automatedPosts.stationPageByStationCode,
            ...ap.stationPageByStationCode,
          }
        : next.automatedPosts.stationPageByStationCode,
    } as OpsSettings["automatedPosts"];
  }
  if (isObject(patch.aiAssistant)) {
    const ai = patch.aiAssistant as Record<string, unknown>;
    next.aiAssistant = {
      ...next.aiAssistant,
      ...ai,
      capabilities: isObject(ai.capabilities)
        ? { ...next.aiAssistant.capabilities, ...ai.capabilities }
        : next.aiAssistant.capabilities,
    } as OpsSettings["aiAssistant"];
  }
  if (isObject(patch.messaging)) {
    const messaging = patch.messaging as Record<string, unknown>;
    next.messaging = {
      ...next.messaging,
      ...(typeof messaging.driversCanMessageAnyone === "boolean"
        ? { driversCanMessageAnyone: messaging.driversCanMessageAnyone }
        : {}),
    };
  }
  if (isObject(patch.notifications)) {
    const notifications = patch.notifications as Record<string, unknown>;
    if (isObject(notifications.events)) {
      next.notifications = {
        events: mergeNotificationEvents(
          next.notifications.events,
          notifications.events as Record<string, unknown>
        ),
      };
    }
  }

  return next;
}

function normalizeWeeklyTierPoints(
  base: OpsSettings["performanceCoaching"]["pointsSystem"]["safety"]["tierPoints"],
  patch: Record<string, unknown>
): OpsSettings["performanceCoaching"]["pointsSystem"]["safety"]["tierPoints"] {
  const read = (keys: string[]) => {
    for (const key of keys) {
      const value = patch[key];
      if (typeof value === "number" && Number.isFinite(value)) return value;
      if (value === null) return null;
    }
    return undefined;
  };

  return {
    platinum: read(["platinum", "fantastic"]) ?? base.platinum,
    gold: read(["gold", "great"]) ?? base.gold,
    silver: read(["silver", "fair"]) ?? base.silver,
    bronze: read(["bronze", "poor"]) ?? base.bronze,
  };
}

function mergePointsSystem(
  base: OpsSettings["performanceCoaching"]["pointsSystem"],
  patch: Record<string, unknown>
): OpsSettings["performanceCoaching"]["pointsSystem"] {
  const next = { ...base, ...patch } as OpsSettings["performanceCoaching"]["pointsSystem"];

  const attendancePatch = patch.attendance;
  if (isObject(attendancePatch)) {
    next.attendance = {
      ...base.attendance,
      ...attendancePatch,
      thresholds: isObject(attendancePatch.thresholds)
        ? { ...base.attendance.thresholds, ...attendancePatch.thresholds }
        : base.attendance.thresholds,
      ...(isObject(attendancePatch.reasonPoints)
        ? {
            reasonPoints: {
              ...base.attendance.reasonPoints,
              ...attendancePatch.reasonPoints,
            },
          }
        : {}),
    };
  }

  for (const key of ["safety", "quality"] as const) {
    const section = patch[key];
    if (!isObject(section)) continue;
    const current = base[key];
    next[key] = {
      ...current,
      ...section,
      thresholds: isObject(section.thresholds)
        ? { ...current.thresholds, ...section.thresholds }
        : current.thresholds,
      ...(isObject(section.tierPoints)
        ? {
            tierPoints: normalizeWeeklyTierPoints(
              current.tierPoints,
              section.tierPoints as Record<string, unknown>
            ),
          }
        : {}),
    };
  }

  return next;
}

export function parseOpsSettings(raw: unknown): OpsSettings {
  const defaults = createDefaultOpsSettings();
  if (!isObject(raw)) {
    return defaults;
  }
  return deepMergeOps(defaults, raw);
}