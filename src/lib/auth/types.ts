/** FRD-aligned client roles for OLOG Logistics platform. */
export type UserRole =
  | "SYSTEM_ADMIN"
  | "COMPANY_ADMIN"
  | "SUPERVISOR"
  | "EMPLOYEE";

export type SchedulableJobRole =
  | "DRIVER"
  | "LEAD_DRIVER"
  | "DISPATCHER";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  tenantId: string | null;
  tenantName: string | null;
  /** Linked workforce employee record (field users). */
  employeeId?: string | null;
  /** Operational job role — Driver, Lead Driver, or Dispatcher. */
  jobRole?: SchedulableJobRole | null;
};

export type AuthSession = {
  user: SessionUser;
  expiresAt: number;
  lastActivityAt: number;
};

export type UserSecuritySettings = {
  mfaEnabled: boolean;
  mfaVerifiedAt: string | null;
  hasTwoFactorSecret: boolean;
  backupCodesRemaining: number;
  setupPending: boolean;
};

export const ROLE_LABELS: Record<UserRole, string> = {
  SYSTEM_ADMIN: "System Administrator",
  COMPANY_ADMIN: "Company Administrator",
  SUPERVISOR: "Supervisor",
  EMPLOYEE: "Field employee",
};
