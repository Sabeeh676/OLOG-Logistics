export type StationRecord = {
  id: string;
  code: string;
  name: string;
  timezone: string;
};

export type WaveRecord = {
  id: string;
  label: string;
  timeIn: string;
  timeOut: string;
  stationCode: string;
};

export type TaskCategoryRecord = {
  id: string;
  name: string;
  icon: string;
  color: string;
  driverApp: boolean;
  active: boolean;
};

export type ChecklistItemRecord = {
  id: string;
  prompt: string;
  icon: string;
  goodAnswer: "yes" | "no";
  active: boolean;
};

export type MappingRule = {
  id: string;
  match: string;
  vehicleClass: string;
};

export type TimeOffReasonRecord = {
  id: string;
  code: string;
  name: string;
  order: number;
  builtIn: boolean;
  hidden: boolean;
};

export type BlackoutPeriodRecord = {
  id: string;
  name: string;
  from: string;
  to: string;
};

export type SurgeWindowRecord = {
  id: string;
  name: string;
  start: string;
  end: string;
  avgShiftsPerDriver: number;
  stationCode: string;
  active: boolean;
};

export type RouteTypeRoleRecord = {
  id: string;
  name: string;
  source: "route_targets" | "dispatch";
  allowedRoles: string[];
};

export type HrStationOverride = {
  otMultiplier?: number | null;
  otThresholdHours?: number | null;
  payrollTaxRate?: number | null;
  workersCompRate?: number | null;
  unemploymentRate?: number | null;
};

export type UniformItemSizeRecord = {
  id: string;
  label: string;
  active: boolean;
};

export type UniformItemRecord = {
  id: string;
  name: string;
  active: boolean;
  sizes: UniformItemSizeRecord[];
};

export type UniformKitRecord = {
  id: string;
  name: string;
  active: boolean;
  stationCodes: string[];
  itemIds: string[];
};

export type UniformsSettings = {
  items: UniformItemRecord[];
  kits: UniformKitRecord[];
};

export type SchedulingOverrideRecord = {
  id: string;
  summary: string;
  reason: string;
  recordedAt: string;
};

export type DashboardOtherCostKind = "monthly" | "weekly" | "one_time";

export type DashboardOtherCostRecord = {
  id: string;
  label: string;
  amount: number | null;
  kind: DashboardOtherCostKind;
  appliesTo: string;
  starts: string;
  ends: string | null;
  active: boolean;
};

export type DashboardStationConfig = {
  brandedBonusEnabled: boolean;
  rateCardNote: string | null;
  rateCardConfirmed: boolean;
  rateCardFileName: string | null;
  rateCardStoragePath: string | null;
};

export type DashboardSettings = {
  selectedStationCode: string;
  stations: Record<string, DashboardStationConfig>;
  otherCosts: DashboardOtherCostRecord[];
  financialTilesByUserId: Record<string, boolean>;
};

export type DispatchStatusTagTone = "green" | "amber" | "red" | "blue" | "teal";

export type DispatchStatusRecord = {
  id: string;
  label: string;
  tagLabel: string;
  tagTone: DispatchStatusTagTone;
  archived: boolean;
  isClassroom: boolean;
};

export type PerformanceTimecardRules = {
  returnGraceMinutes: number;
  clockInEarlyMinutes: number;
  clockInLateMinutes: number;
  clockOutLateMinutes: number;
  mealChecksEnabled: boolean;
  mealRequiredAfterHours: number;
};

export type PerformanceEmployeeReminders = {
  clockOutReminderEnabled: boolean;
  reminderTime: string;
  nextDayTextEnabled: boolean;
  clockOutReminderEn: string;
  clockOutReminderEs: string;
  nextDayTextEn: string;
  nextDayTextEs: string;
  missingPunchEs: string;
};

export type AutoCoachingTypeRecord = {
  id: string;
  name: string;
  builtIn: boolean;
  archived: boolean;
  automaticEnabled: boolean;
  manualEnabled: boolean;
  severityLabel: string;
  bottomN: number;
  subjectTemplate: string;
  bodyTemplate: string;
  availableTags: string[];
};

export type AutoCoachingSettings = {
  ccEmails: string;
  types: AutoCoachingTypeRecord[];
};

export type CoachingSeverityColorId =
  | "teal"
  | "blue"
  | "green"
  | "amber"
  | "orange"
  | "red"
  | "maroon"
  | "purple"
  | "slate";

export type CoachingSeverityLevelRecord = {
  id: string;
  label: string;
  colorId: CoachingSeverityColorId;
  builtIn: boolean;
  archived: boolean;
};

export type CoachingVideoGroupId =
  | "pod"
  | "customer-feedback"
  | "dsb"
  | "dcr"
  | "dvic"
  | "netradyne"
  | "other";

export type CoachingVideoLocale = "en" | "es";

export type CoachingVideoSlotRecord = {
  id: string;
  groupId: CoachingVideoGroupId;
  label: string;
  builtIn: boolean;
  archived: boolean;
  autoMatchReason: string | null;
  enFileName: string | null;
  enStoragePath: string | null;
  esFileName: string | null;
  esStoragePath: string | null;
};

export type CoachingVideosSettings = {
  requireAcknowledgeAndWatch: boolean;
  hardBlockAfter48Hours: boolean;
  slots: CoachingVideoSlotRecord[];
};

export type PointsSystemThresholds = {
  rollingWindowDays: number;
  atRiskAt: number | null;
  terminationAt: number | null;
};

export type PointsAttendanceReasonPoints = {
  callOffWithoutNotice: number | null;
  callOffWithNotice: number | null;
  noCallNoShow: number | null;
  late: number | null;
};

export type PointsTierPoints = {
  platinum: number | null;
  gold: number | null;
  silver: number | null;
  bronze: number | null;
};

export type PointsAttendanceSettings = {
  enabled: boolean;
  thresholds: PointsSystemThresholds;
  reasonPoints: PointsAttendanceReasonPoints;
};

export type PointsTierBasedSettings = {
  enabled: boolean;
  thresholds: PointsSystemThresholds;
  tierPoints: PointsTierPoints;
};

export type PointsSystemSettings = {
  attendance: PointsAttendanceSettings;
  safety: PointsTierBasedSettings;
  quality: PointsTierBasedSettings;
};

export type PerformanceCoachingSettings = {
  dispatchStatuses: DispatchStatusRecord[];
  coachingEmailCc: string;
  timecardRules: PerformanceTimecardRules;
  employeeReminders: PerformanceEmployeeReminders;
  textConsentByEmployeeId: Record<string, { paperConsent: boolean }>;
  autoCoaching: AutoCoachingSettings;
  severityLevels: CoachingSeverityLevelRecord[];
  coachingVideos: CoachingVideosSettings;
  pointsSystem: PointsSystemSettings;
};

export type SchedulingRulesSettings = {
  minRestEnabled: boolean;
  minRestHours: number;
  maxConsecutiveDaysEnabled: boolean;
  maxConsecutiveDays: number;
  maxHoursEnabled: boolean;
  maxHoursPerDay: number;
  maxHoursPerWeek: number;
  overrides: SchedulingOverrideRecord[];
};

export type HrStaffingSettings = {
  timeOff: {
    maxRequestsPerDay: number | null;
    requestEmailSubject: string;
    requestEmailBody: string;
    blackoutPeriods: BlackoutPeriodRecord[];
    reasons: TimeOffReasonRecord[];
  };
  openShiftsVto: {
    openShiftsCompanyEnabled: boolean;
    vtoCompanyEnabled: boolean;
    vtoFirstComeFirstServed: boolean;
    stationOpenShifts: "follow" | "on" | "off";
    stationVto: "follow" | "on" | "off";
    stationVtoMode: "follow" | "approve" | "fcfs";
  };
  staffingSurge: {
    callOffsPerDay: number;
    downRateOverridePercent: number | null;
    rentalKeepWeeks: number;
    rentalCostPerVanPerWeek: number | null;
    surgeWindows: SurgeWindowRecord[];
  };
  routeTypes: RouteTypeRoleRecord[];
  mealBreaks: {
    stationCode: string;
    requiredMinutes: number;
    windowStart: string;
    windowEnd: string;
  };
  laborPay: {
    company: {
      otMultiplier: number;
      otThresholdHoursPerWeek: number;
      amberWarnFraction: number;
      payrollTaxRatePercent: number;
      workersCompRatePercent: number;
      unemploymentRatePercent: number;
      unpaidBreakMinutesPerShift: number;
    };
    stationOverrides: Record<string, HrStationOverride>;
    wagesEffectiveFrom: string;
    roleWages: Record<string, number | null>;
    salaryEffectiveFrom: string;
  };
};

export type DispatchAssistantPlaybookEntry = {
  id: string;
  title: string;
  body: string;
  critical: boolean;
  active: boolean;
};

export type DispatchAssistantMessageTemplate = {
  id: string;
  triggerKey: string;
  body: string;
  active: boolean;
};

export type DispatchAssistantDriverMapping = {
  id: string;
  employeeId: string;
  integration: string;
  externalDriverId: string;
};

export type DispatchAssistantSettings = {
  aiAssistantEnabled: boolean;
  dispatchPhoneByStationCode: Record<string, string>;
  chatRetentionDays: number;
  playbook: DispatchAssistantPlaybookEntry[];
  messageTemplates: DispatchAssistantMessageTemplate[];
  driverIdMappings: DispatchAssistantDriverMapping[];
};

export type AutomatedPostChampionDayTheme =
  | "no_post"
  | "customer_satisfaction"
  | "delivery_success_behaviors"
  | "safety"
  | "delivery_completion"
  | "photo_on_delivery";

export type AutomatedPostDefaultPage = "pick_when_approving" | "company_default";

export type AutomatedPostTypeSchedule = {
  enabled: boolean;
  draftOnWeekday: number;
  draftsAppearAt: string;
  defaultPage: AutomatedPostDefaultPage;
};

export type AutomatedPostsSettings = {
  voice: string;
  birthdaysThisWeek: AutomatedPostTypeSchedule;
  dailyChampions: AutomatedPostTypeSchedule & {
    championDayByWeekday: Record<string, AutomatedPostChampionDayTheme>;
    minDaysWorkedLast4Weeks: number;
  };
  stationPageByStationCode: Record<string, "use_default" | AutomatedPostDefaultPage>;
};

export type AiAssistantCapabilityId =
  | "roster"
  | "performance"
  | "coaching"
  | "scorecard_trends"
  | "quality_dsb"
  | "driver_risk"
  | "driver_360"
  | "training"
  | "schedule_coverage"
  | "member_schedule"
  | "call_offs"
  | "time_off_requests"
  | "dispatch_history"
  | "demand_forecast"
  | "compliance_rules"
  | "compliance_overrides"
  | "documents"
  | "vehicles"
  | "incidents"
  | "pay_rates"
  | "station_health";

export type AiAssistantSettings = {
  defaultPerformanceMetric: string;
  defaultLookbackWindow: string;
  capabilities: Record<AiAssistantCapabilityId, boolean>;
};

export type MessagingSettings = {
  /** When false, drivers may only message management roles — not other drivers. */
  driversCanMessageAnyone: boolean;
};

export type NotificationChannel = "web" | "email" | "mobile" | "ack";

export type NotificationEventDelivery = Record<NotificationChannel, boolean>;

export type NotificationEventId =
  | "announcements"
  | "recurring_announcements"
  | "chat_mentions"
  | "chat_messages"
  | "coaching_issued"
  | "document_sent"
  | "station_short_of_efr_vans"
  | "incident_created"
  | "incident_form_sent_to_driver"
  | "newsfeed"
  | "newsfeed_mentions"
  | "open_shift_requests"
  | "open_shift_posted"
  | "open_shift_updates"
  | "schedule_published"
  | "task_assigned"
  | "task_completed"
  | "time_off_decisions"
  | "vto_accepted"
  | "vto_offered"
  | "vto_request_updates"
  | "vto_requested"
  | "vto_taken"
  | "vto_undone";

export type NotificationsSettings = {
  events: Record<NotificationEventId, NotificationEventDelivery>;
};

export type OpsSettings = {
  companyTimezone: string;
  stations: StationRecord[];
  waves: WaveRecord[];
  amazon: {
    companyId: string;
    dspCode: string;
    performanceUrl: string;
    confirmed: boolean;
  };
  dailySync: {
    enabled: boolean;
    startMode: "first_sync" | "auto_manager";
    notBeforeTime: string;
    /** Per-import toggles from Settings → Company → Daily sync (catalog item ids). */
    enabledJobs?: Record<string, boolean>;
    /** Weeks/days windows for Amazon data feeds (matches plugin `amazon-feeds-lib` keys). */
    feedSpans?: {
      capacity_plan?: number;
      weekly_roster?: number;
      safety_da_daily?: number;
      fleet_payment?: number;
    };
    /** Station-local HH:mm times for scheduled Amazon reports sync (e.g. 13:30). */
    reportTimes?: string[];
    jobSchedules?: Record<
      string,
      {
        when?:
          | "first_sync"
          | "after_wave_start"
          | "after_wave_end"
          | "after_last_wave_end"
          | "after_end_of_day"
          | "set_times";
        offsetMinutes?: number;
        times?: string[];
        extraDvicPass?: boolean;
        saveMode?: "auto" | "ask";
        retries?: number;
      }
    >;
  };
  incidents: {
    requireSameDay: boolean;
    formExpiresHours: number;
  };
  vans: {
    autoProposeOnImport: boolean;
    excludeGrounded: boolean;
    routeServiceTypeRules: MappingRule[];
    vehicleTypeRules: MappingRule[];
    ownershipPriority: string[];
    brandPriority: string[];
    affinityLearning: {
      enabled: boolean;
      halfLifeDays: number;
      minObservations: number;
      rankedVansPerDriver: number;
      lookbackDays: number;
    };
    dvicMinSecondsDefault: number;
    dvicMinSecondsByClass: Record<string, number>;
  };
  taskCategories: TaskCategoryRecord[];
  checklist: {
    preShift: ChecklistItemRecord[];
    postShift: ChecklistItemRecord[];
  };
  setupReviewed: {
    performanceThresholds: boolean;
    documentSettings: boolean;
  };
  hrStaffing: HrStaffingSettings;
  uniforms: UniformsSettings;
  schedulingRules: SchedulingRulesSettings;
  dashboard: DashboardSettings;
  performanceCoaching: PerformanceCoachingSettings;
  dispatchAssistant: DispatchAssistantSettings;
  automatedPosts: AutomatedPostsSettings;
  aiAssistant: AiAssistantSettings;
  messaging: MessagingSettings;
  notifications: NotificationsSettings;
};

export type OpsSettingsRecord = OpsSettings & {
  tenantId: string;
  updatedAt: string;
};