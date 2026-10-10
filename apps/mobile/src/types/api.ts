export type UserRole =
  | "SYSTEM_ADMIN"
  | "COMPANY_ADMIN"
  | "SUPERVISOR"
  | "EMPLOYEE";

export type WorkforceRoleSlug =
  | "ADMIN"
  | "SUPERVISOR"
  | "DISPATCHER"
  | "DRIVER";

export type SecurityPermission =
  | "field.schedule"
  | "field.timecard"
  | "field.inspections"
  | "field.marketplace"
  | "field.leave"
  | "field.onboarding"
  | "communications.participate"
  | "dispatch.manage"
  | "scheduling.manage"
  | "tasks.manage";

export type SecurityPermissionMap = Partial<Record<SecurityPermission, boolean>>;

export type TenantModuleSlug =
  | "employees"
  | "vehicles"
  | "scheduling"
  | "dispatch"
  | "gps"
  | "timecard"
  | "leave"
  | "timesheets"
  | "payroll"
  | "marketplace"
  | "communications"
  | "hr"
  | "inspections"
  | "tasks"
  | "reports"
  | "audit"
  | "performance";

export type TenantModuleMap = Record<TenantModuleSlug, boolean>;

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  tenantId: string | null;
  tenantName: string | null;
  employeeId?: string | null;
  jobRole?: SchedulableJobRole | null;
  workforceRoles?: WorkforceRoleSlug[];
  permissions?: SecurityPermissionMap;
  enabledModules?: TenantModuleMap;
};

export type SchedulableJobRole = "DRIVER" | "LEAD_DRIVER" | "DISPATCHER";

export type AmazonPerformanceSnapshot = {
  id: string;
  weekKey: string;
  weekLabel: string | null;
  overallScore: number | null;
  overallStanding: string | null;
  safetyStanding: string | null;
  qualityStanding: string | null;
  reliabilityStanding: string | null;
};

export type LoginResponse =
  | {
      user: SessionUser;
      token: string;
      tenantId: string | null;
      message: string;
      mfaRequired?: false;
      mustChangePassword?: false;
    }
  | {
      mfaRequired: true;
      challengeToken: string;
      message: string;
    }
  | {
      mustChangePassword: true;
      changeToken: string;
      message: string;
    };

export type DriverShift = {
  id: string;
  tenantId: string;
  startTime: string;
  endTime: string;
  status: "UNASSIGNED" | "ASSIGNED" | "COMPLETED" | "CANCELLED";
  depotName: string | null;
  depotAddress: string | null;
  depotLatitude: number | null;
  depotLongitude: number | null;
  location: string | null;
  notes: string | null;
};

export type MyShiftsResponse = {
  shifts: DriverShift[];
};

export type MyRosterAssignment = {
  dayOfWeek: number;
  blockType: string;
  note: string | null;
};

export type MyRosterResponse = {
  weekStart: string;
  publishedAt: string;
  assignments: MyRosterAssignment[];
};

export type ClockPayload = {
  shiftId: string;
  timestamp: string;
  latitude: number;
  longitude: number;
};

export type ApiErrorBody = {
  error: string;
  code?: string;
  details?: unknown;
};

export type AttendanceStatus = "CLOCKED_OUT" | "WORKING" | "ON_BREAK";

export type TimePunchType =
  | "CLOCK_IN"
  | "CLOCK_OUT"
  | "BREAK_START"
  | "BREAK_END";

export type TimePunchRecord = {
  id: string;
  type: TimePunchType;
  punchedAt: string;
  shiftId: string | null;
};

export type AttendanceSnapshot = {
  status: AttendanceStatus;
  allowedActions: TimePunchType[];
  lastPunch: TimePunchRecord | null;
  punches: TimePunchRecord[];
  activeShift: {
    id: string;
    startTime: string;
    endTime: string;
    location: string | null;
  } | null;
};

export type TimesheetSummary = {
  id: string;
  periodStart: string;
  periodEnd: string;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  status: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
};

export type MyActivityResponse = {
  today: AttendanceSnapshot;
  timesheets: TimesheetSummary[];
  recentPunches: TimePunchRecord[];
};

export type BreakPunchResponse = {
  punch: TimePunchRecord;
  snapshot: AttendanceSnapshot;
  message: string;
};

export type LeaveType =
  | "VACATION"
  | "SICK"
  | "PTO"
  | "PERSONAL"
  | "UNPAID";

export type LeaveBalance = {
  id: string;
  leaveType: LeaveType;
  allocated: number;
  used: number;
  available: number;
};

export type LeaveBalancesResponse = {
  balances: LeaveBalance[];
};

export type LeaveRequestStatus = "PENDING" | "APPROVED" | "REJECTED";

export type LeaveRequest = {
  id: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  totalHours: number;
  status: LeaveRequestStatus;
  reason: string | null;
  insufficientBalance: boolean;
  createdAt: string;
};

export type LeaveRequestsResponse = {
  requests: LeaveRequest[];
};

export type CreateLeaveRequestPayload = {
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason?: string;
};

export type CreateLeaveRequestResponse = {
  request: LeaveRequest;
  balanceWarning: boolean;
  message: string;
};

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  VACATION: "Annual / Vacation",
  SICK: "Sick",
  PTO: "PTO",
  PERSONAL: "Personal",
  UNPAID: "Unpaid",
};

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  CLOCKED_OUT: "Clocked Out",
  WORKING: "On Shift",
  ON_BREAK: "On Break",
};

export const PUNCH_TYPE_LABELS: Record<TimePunchType, string> = {
  CLOCK_IN: "Clock In",
  CLOCK_OUT: "Clock Out",
  BREAK_START: "Break Start",
  BREAK_END: "Break End",
};

export type MobileHomeSummary = {
  greetingName: string;
  nextShift: DriverShift | null;
  attendance: AttendanceSnapshot;
  hoursToday: number;
  unreadCount: number;
  openShiftCount: number;
  openTaskCount: number;
  onboardingStatus: string | null;
  onboardingIncomplete: boolean;
  onboardingCompletedCount: number;
  onboardingRequiredCount: number;
  isDispatcher: boolean;
  canDispatch: boolean;
  canTeamSchedule: boolean;
};

export type RouteStatus = "PENDING" | "EN_ROUTE" | "DELIVERED" | "CANCELLED";

export type DispatchRoute = {
  id: string;
  routeNumber: string;
  origin: string;
  destination: string;
  status: RouteStatus;
  driverId: string | null;
  vehicleId: string | null;
  notes: string | null;
  driver: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  } | null;
  vehicle: {
    id: string;
    unitNumber: string;
    licensePlate: string | null;
  } | null;
};

export type DispatchAssignableOption = {
  id: string;
  label: string;
  compliant: boolean;
};

export type DispatchBoardResponse = {
  routes: DispatchRoute[];
  drivers: DispatchAssignableOption[];
  vehicles: DispatchAssignableOption[];
};

export const ROUTE_STATUS_LABELS: Record<RouteStatus, string> = {
  PENDING: "Pending",
  EN_ROUTE: "En route",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export type TeamScheduleEmployee = {
  id: string;
  label: string;
  employeeCode: string;
  jobRole: SchedulableJobRole | null;
  jobRoleLabel: string | null;
};

export type TeamScheduleShift = {
  id: string;
  startTime: string;
  endTime: string;
  status: DriverShift["status"];
  assignedEmployeeId: string | null;
  location: string | null;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  } | null;
};

export type TeamScheduleResponse = {
  weekStart: string;
  weekEnd: string;
  shifts: TeamScheduleShift[];
  employees: TeamScheduleEmployee[];
};

export type TaskStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type Task = {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null;
  completionNotes: string | null;
  signatureUrl: string | null;
  completedAt: string | null;
  createdAt: string;
  photos: Array<{ id: string; url: string; createdAt: string }>;
};

export type TasksResponse = {
  tasks: Task[];
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

export type OpenShift = DriverShift & {
  claimCount: number;
  myClaimStatus: "PENDING" | "APPROVED" | "REJECTED" | null;
};

export type ClaimShiftPayload = {
  shiftId: string;
  notes?: string;
};

export type ShiftSwapPerson = {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
};

export type ShiftSwapShift = {
  id: string;
  startTime: string;
  endTime: string;
  location: string | null;
};

export type ShiftSwapRecord = {
  id: string;
  status: string;
  notes: string | null;
  createdAt: string;
  requester: ShiftSwapPerson;
  targetEmployee: ShiftSwapPerson | null;
  requesterShift: ShiftSwapShift;
  targetShift: ShiftSwapShift | null;
};

export type SwapCandidateShift = ShiftSwapShift & {
  employee: ShiftSwapPerson;
};

export type ShiftSwapOptionsResponse = {
  myShifts: DriverShift[];
  teamShifts: SwapCandidateShift[];
  mySwaps: ShiftSwapRecord[];
};

export const SHIFT_SWAP_STATUS_LABELS: Record<string, string> = {
  REQUESTED: "Requested",
  PENDING_APPROVAL: "Pending approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export type ChatContact = {
  userId: string | null;
  employeeId: string;
  name: string;
  email: string;
  role: UserRole;
  employeeCode: string;
  canMessage: boolean;
  conversationId: string | null;
};

export type Conversation = {
  id: string;
  type: "DIRECT" | "GROUP" | "LOCATION";
  name: string | null;
  displayName: string;
  systemKey: string | null;
  membersLocked: boolean;
  adminOnlyPost: boolean;
  canManageMembers: boolean;
  canPostMessage: boolean;
  locationId: string | null;
  participantIds: string[];
  participantNames: string[];
  memberCount: number;
  lastMessage: string | null;
  lastMessageAt: string | null;
  updatedAt: string;
  accentColor: string | null;
  unreadCount?: number;
};

export type ChatMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  content: string;
  createdAt: string;
  isMine: boolean;
  readByMe: boolean;
  readByOthersCount: number;
  recipientCount: number;
};

export type Announcement = {
  id: string;
  title: string;
  content: string;
  scope: string;
  authorName: string;
  publishedAt: string;
  readByMe: boolean;
  commentCount: number;
  commentsEnabled: boolean;
};

export type AnnouncementComment = {
  id: string;
  announcementId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
  isMine: boolean;
};

export type CommsLocation = {
  id: string;
  name: string;
};

export type AvailabilityRecord = {
  id: string;
  tenantId: string;
  employeeId: string;
  employeeName: string | null;
  kind: "UNAVAILABLE" | "PREFERRED";
  isRecurring: boolean;
  daysOfWeek: number[];
  specificDate: string | null;
  endDate: string | null;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  summary: string;
};

export type CreateAvailabilityPayload = {
  kind?: "UNAVAILABLE" | "PREFERRED";
  isRecurring: boolean;
  daysOfWeek?: number[];
  specificDate?: string;
  endDate?: string;
  startTime: string;
  endTime: string;
  notes?: string;
};

export type OnboardingItem = {
  id: string;
  status: string;
  requirement: {
    id: string;
    title: string;
    description: string | null;
    requiresUpload: boolean;
    requiresSignature: boolean;
    documentCategory: string | null;
  };
  document: { id: string; title: string; downloadUrl: string } | null;
};

export type OnboardingPayload = {
  employeeId: string;
  onboardingStatus: string;
  onboardingCompletedAt: string | null;
  items: OnboardingItem[];
};

export type NotificationFeed = {
  unreadCount: number;
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    createdAt: string;
    readAt: string | null;
  }>;
};

export type VehicleOption = {
  id: string;
  unitNumber: string;
  licensePlate: string | null;
  make: string | null;
  model: string | null;
  vin: string | null;
  isActive: boolean;
  currentMileage?: number | null;
};

export type VehicleLookupResult = {
  id: string;
  unitNumber: string;
  licensePlate: string | null;
  make: string | null;
  model: string | null;
  vin: string | null;
  isActive: boolean;
};

export type InspectionType = "PRE_TRIP" | "POST_TRIP";

export type VehicleInspection = {
  id: string;
  inspectionType: InspectionType;
  status: string;
  checklist?: Record<string, boolean>;
  mileage: number | null;
  hasDefects: boolean;
  defectNotes: string | null;
  defectPhotos: string[];
  dashLightsOn?: boolean | null;
  dashLightsNotes?: string | null;
  submittedAt: string;
  inspectorName?: string | null;
  vehicle: {
    id: string;
    unitNumber: string;
    licensePlate: string | null;
  } | null;
};

export type SubmitInspectionPayload = {
  vehicleId: string;
  inspectionType: InspectionType;
  fuelLevel: "EMPTY" | "QUARTER" | "HALF" | "THREE_QUARTER" | "FULL";
  tiresOk: boolean;
  lightsOk: boolean;
  signalsOk: boolean;
  seatbeltOk: boolean;
  fluidsOk: boolean;
  wipersOk: boolean;
  mirrorsOk: boolean;
  windshieldOk: boolean;
  rearCameraOk: boolean;
  doorsOk: boolean;
  mileage?: number;
  defectNotes?: string;
  defectPhotos?: string[];
  dashLightsOn?: boolean;
  dashLightsNotes?: string;
};

export const INSPECTION_TYPE_LABELS: Record<InspectionType, string> = {
  PRE_TRIP: "Pre-Trip",
  POST_TRIP: "Post-Trip",
};
