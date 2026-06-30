import { DEFAULT_HOLIDAY_PAY_MULTIPLIER } from "@/lib/holidays/types";
import { roundHours } from "@/lib/timesheets/types";
import type { PayrollPayBreakdown } from "@/lib/payroll/types";

const DEFAULT_OVERTIME_MULTIPLIER = 1.5;
const DEFAULT_DOUBLE_TIME_MULTIPLIER = 2;

function toMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function parseRate(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : null;
}

export function calculatePayrollAmounts(input: {
  regularHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  holidayHours?: number;
  hourlyRate?: unknown;
  overtimeRate?: unknown;
  holidayPayMultiplier?: unknown;
}): PayrollPayBreakdown {
  const regularHours = roundHours(input.regularHours);
  const overtimeHours = roundHours(input.overtimeHours);
  const doubleTimeHours = roundHours(input.doubleTimeHours);
  const holidayHours = roundHours(input.holidayHours ?? 0);

  const hourlyRate = parseRate(input.hourlyRate) ?? 0;
  const overtimeRate =
    parseRate(input.overtimeRate) ?? toMoney(hourlyRate * DEFAULT_OVERTIME_MULTIPLIER);
  const doubleTimeRate = toMoney(hourlyRate * DEFAULT_DOUBLE_TIME_MULTIPLIER);
  const holidayMultiplier =
    parseRate(input.holidayPayMultiplier) ?? DEFAULT_HOLIDAY_PAY_MULTIPLIER;
  const holidayRate = toMoney(hourlyRate * holidayMultiplier);

  const regularPay = toMoney(regularHours * hourlyRate);
  const overtimePay = toMoney(overtimeHours * overtimeRate);
  const doubleTimePay = toMoney(doubleTimeHours * doubleTimeRate);
  const holidayPay = toMoney(holidayHours * holidayRate);
  const grossPay = toMoney(regularPay + overtimePay + doubleTimePay + holidayPay);

  return {
    hourlyRate,
    overtimeRate,
    doubleTimeRate,
    holidayRate,
    regularPay,
    overtimePay,
    doubleTimePay,
    holidayPay,
    grossPay,
    missingPayRate: hourlyRate <= 0,
  };
}

export function formatMoney(amount: number): string {
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
