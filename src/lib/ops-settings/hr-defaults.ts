import type { HrStaffingSettings, RouteTypeRoleRecord } from "@/lib/ops-settings/types";

const DEFAULT_ROUTE_TYPES: Omit<RouteTypeRoleRecord, "id">[] = [
  { name: "Standard Parcel", source: "route_targets", allowedRoles: [] },
  { name: "WW Hub Transport - CDV 16FT", source: "route_targets", allowedRoles: [] },
  { name: "AmFlex Vehicle", source: "dispatch", allowedRoles: [] },
  { name: "Nursery Route Level 1", source: "dispatch", allowedRoles: [] },
  { name: "Nursery Route Level 2", source: "dispatch", allowedRoles: [] },
  { name: "Nursery Route Level 3", source: "dispatch", allowedRoles: [] },
  {
    name: "Standard Parcel - Extra Large Van - US",
    source: "dispatch",
    allowedRoles: [],
  },
  { name: "Standard Parcel - Large Van", source: "dispatch", allowedRoles: [] },
];

export const DRIVER_ROLE_OPTIONS = [
  "CDV Driver",
  "Driver",
  "EDV Driver",
  "Step Van Driver",
] as const;

export function createDefaultHrStaffing(): HrStaffingSettings {
  return {
    timeOff: {
      maxRequestsPerDay: null,
      requestEmailSubject: "Time off request from DRIVER_NAME",
      requestEmailBody:
        "DRIVER_NAME requested TYPE (KIND) for DATE at STATION.\nNote: NOTE",
      blackoutPeriods: [],
      reasons: [
        { id: "reason-vacation", code: "vacation", name: "Vacation", order: 10, builtIn: true, hidden: false },
        { id: "reason-sick", code: "sick", name: "Sick", order: 20, builtIn: true, hidden: false },
        { id: "reason-personal", code: "personal", name: "Personal", order: 30, builtIn: true, hidden: false },
        { id: "reason-unpaid", code: "unpaid", name: "Unpaid", order: 40, builtIn: true, hidden: false },
      ],
    },
    openShiftsVto: {
      openShiftsCompanyEnabled: false,
      vtoCompanyEnabled: true,
      vtoFirstComeFirstServed: false,
      stationOpenShifts: "follow",
      stationVto: "follow",
      stationVtoMode: "follow",
    },
    staffingSurge: {
      callOffsPerDay: 0,
      downRateOverridePercent: null,
      rentalKeepWeeks: 2,
      rentalCostPerVanPerWeek: null,
      surgeWindows: [],
    },
    routeTypes: DEFAULT_ROUTE_TYPES.map((row, index) => ({
      id: `rt-${index}`,
      ...row,
    })),
    mealBreaks: {
      stationCode: "WNY2",
      requiredMinutes: 30,
      windowStart: "11:00",
      windowEnd: "14:00",
    },
    laborPay: {
      company: {
        otMultiplier: 1.5,
        otThresholdHoursPerWeek: 40,
        amberWarnFraction: 0.9,
        payrollTaxRatePercent: 0,
        workersCompRatePercent: 0,
        unemploymentRatePercent: 0,
        unpaidBreakMinutesPerShift: 0,
      },
      stationOverrides: {},
      wagesEffectiveFrom: new Date().toISOString().slice(0, 10),
      roleWages: {
        Driver: null,
        "CDV Driver": null,
        "EDV Driver": null,
        "Step Van Driver": null,
      },
      salaryEffectiveFrom: new Date().toISOString().slice(0, 10),
    },
  };
}