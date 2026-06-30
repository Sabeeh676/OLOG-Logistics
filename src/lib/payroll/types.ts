export const PAYROLL_EXPORT_FORMATS = [
  "STANDARD",
  "ADP",
  "GUSTO",
  "QUICKBOOKS",
  "PAYCHEX",
] as const;

export type PayrollExportFormat = (typeof PAYROLL_EXPORT_FORMATS)[number];

export const PAYROLL_FORMAT_LABELS: Record<PayrollExportFormat, string> = {
  STANDARD: "Standard CSV (hours + pay)",
  ADP: "ADP Workforce Now",
  GUSTO: "Gusto",
  QUICKBOOKS: "QuickBooks Payroll",
  PAYCHEX: "Paychex",
};

export type PayrollPayBreakdown = {
  hourlyRate: number;
  overtimeRate: number;
  doubleTimeRate: number;
  holidayRate: number;
  regularPay: number;
  overtimePay: number;
  doubleTimePay: number;
  holidayPay: number;
  grossPay: number;
  missingPayRate: boolean;
};

export type PayrollExportRow = {
  timesheetId: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  email: string;
  payrollId: string | null;
  periodStart: string;
  periodEnd: string;
  regularHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  holidayHours: number;
  totalHours: number;
  pay: PayrollPayBreakdown;
};
