import type { PayrollExportFormat, PayrollExportRow } from "@/lib/payroll/types";

function escapeCsvValue(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatHours(hours: number): string {
  return hours.toFixed(2);
}

function formatRate(rate: number): string {
  return rate.toFixed(2);
}

function formatAmount(amount: number): string {
  return amount.toFixed(2);
}

function buildStandardCsv(rows: PayrollExportRow[]): string {
  const header = [
    "Employee Name",
    "Payroll ID",
    "Employee Code",
    "Email",
    "Pay Period Start",
    "Pay Period End",
    "Regular Hours",
    "Overtime Hours",
    "Double-Time Hours",
    "Holiday Hours",
    "Total Hours",
    "Hourly Rate",
    "Overtime Rate",
    "Holiday Rate",
    "Regular Pay",
    "Overtime Pay",
    "Double-Time Pay",
    "Holiday Pay",
    "Gross Pay",
  ];

  const lines = rows.map((row) =>
    [
      escapeCsvValue(row.employeeName),
      escapeCsvValue(row.payrollId ?? ""),
      escapeCsvValue(row.employeeCode),
      escapeCsvValue(row.email),
      row.periodStart,
      row.periodEnd,
      formatHours(row.regularHours),
      formatHours(row.overtimeHours),
      formatHours(row.doubleTimeHours),
      formatHours(row.holidayHours),
      formatHours(row.totalHours),
      formatRate(row.pay.hourlyRate),
      formatRate(row.pay.overtimeRate),
      formatRate(row.pay.holidayRate),
      formatAmount(row.pay.regularPay),
      formatAmount(row.pay.overtimePay),
      formatAmount(row.pay.doubleTimePay),
      formatAmount(row.pay.holidayPay),
      formatAmount(row.pay.grossPay),
    ].join(",")
  );

  return `${[header.join(","), ...lines].join("\r\n")}\r\n`;
}

/** ADP Workforce Now — time import layout (simplified). */
function buildAdpCsv(rows: PayrollExportRow[]): string {
  const header = [
    "File #",
    "Employee Name",
    "Reg Hours",
    "OT Hours",
    "Hours 3 Code",
    "Hours 3 Amount",
    "Gross Pay",
  ];

  const lines = rows.map((row) =>
    [
      escapeCsvValue(row.payrollId ?? row.employeeCode),
      escapeCsvValue(row.employeeName),
      formatHours(row.regularHours),
      formatHours(row.overtimeHours),
      row.holidayHours > 0 ? "HOL" : "DT",
      formatHours(row.holidayHours > 0 ? row.holidayHours : row.doubleTimeHours),
      formatAmount(row.pay.grossPay),
    ].join(",")
  );

  return `${[header.join(","), ...lines].join("\r\n")}\r\n`;
}

/** Gusto payroll hours import layout. */
function buildGustoCsv(rows: PayrollExportRow[]): string {
  const header = [
    "first_name",
    "last_name",
    "employee_id",
    "regular_hours",
    "overtime_hours",
    "double_overtime_hours",
    "holiday_hours",
    "hourly_rate",
    "gross_pay",
  ];

  const lines = rows.map((row) => {
    const [firstName, ...rest] = row.employeeName.split(" ");
    const lastName = rest.join(" ") || firstName;

    return [
      escapeCsvValue(firstName),
      escapeCsvValue(lastName),
      escapeCsvValue(row.payrollId ?? row.employeeCode),
      formatHours(row.regularHours),
      formatHours(row.overtimeHours),
      formatHours(row.doubleTimeHours),
      formatHours(row.holidayHours),
      formatRate(row.pay.hourlyRate),
      formatAmount(row.pay.grossPay),
    ].join(",");
  });

  return `${[header.join(","), ...lines].join("\r\n")}\r\n`;
}

/** QuickBooks — one row per pay component. */
function buildQuickBooksCsv(rows: PayrollExportRow[]): string {
  const header = ["Employee", "Payroll Item", "Hours", "Rate", "Amount"];
  const lines: string[] = [];

  for (const row of rows) {
    if (row.regularHours > 0) {
      lines.push(
        [
          escapeCsvValue(row.employeeName),
          "Regular Pay",
          formatHours(row.regularHours),
          formatRate(row.pay.hourlyRate),
          formatAmount(row.pay.regularPay),
        ].join(",")
      );
    }
    if (row.overtimeHours > 0) {
      lines.push(
        [
          escapeCsvValue(row.employeeName),
          "Overtime Pay",
          formatHours(row.overtimeHours),
          formatRate(row.pay.overtimeRate),
          formatAmount(row.pay.overtimePay),
        ].join(",")
      );
    }
    if (row.doubleTimeHours > 0) {
      lines.push(
        [
          escapeCsvValue(row.employeeName),
          "Double Time Pay",
          formatHours(row.doubleTimeHours),
          formatRate(row.pay.doubleTimeRate),
          formatAmount(row.pay.doubleTimePay),
        ].join(",")
      );
    }
    if (row.holidayHours > 0) {
      lines.push(
        [
          escapeCsvValue(row.employeeName),
          "Holiday Pay",
          formatHours(row.holidayHours),
          formatRate(row.pay.holidayRate),
          formatAmount(row.pay.holidayPay),
        ].join(",")
      );
    }
  }

  return `${[header.join(","), ...lines].join("\r\n")}\r\n`;
}

/** Paychex — component-based earnings file. */
function buildPaychexCsv(rows: PayrollExportRow[]): string {
  const header = [
    "Employee ID",
    "Employee Name",
    "Pay Component",
    "Hours",
    "Rate",
    "Earnings",
  ];
  const lines: string[] = [];

  for (const row of rows) {
    const employeeId = row.payrollId ?? row.employeeCode;

    if (row.regularHours > 0) {
      lines.push(
        [
          escapeCsvValue(employeeId),
          escapeCsvValue(row.employeeName),
          "REG",
          formatHours(row.regularHours),
          formatRate(row.pay.hourlyRate),
          formatAmount(row.pay.regularPay),
        ].join(",")
      );
    }
    if (row.overtimeHours > 0) {
      lines.push(
        [
          escapeCsvValue(employeeId),
          escapeCsvValue(row.employeeName),
          "OT",
          formatHours(row.overtimeHours),
          formatRate(row.pay.overtimeRate),
          formatAmount(row.pay.overtimePay),
        ].join(",")
      );
    }
    if (row.doubleTimeHours > 0) {
      lines.push(
        [
          escapeCsvValue(employeeId),
          escapeCsvValue(row.employeeName),
          "DT",
          formatHours(row.doubleTimeHours),
          formatRate(row.pay.doubleTimeRate),
          formatAmount(row.pay.doubleTimePay),
        ].join(",")
      );
    }
    if (row.holidayHours > 0) {
      lines.push(
        [
          escapeCsvValue(employeeId),
          escapeCsvValue(row.employeeName),
          "HOL",
          formatHours(row.holidayHours),
          formatRate(row.pay.holidayRate),
          formatAmount(row.pay.holidayPay),
        ].join(",")
      );
    }
  }

  return `${[header.join(","), ...lines].join("\r\n")}\r\n`;
}

export function buildPayrollExportFile(
  rows: PayrollExportRow[],
  format: PayrollExportFormat
): string {
  switch (format) {
    case "ADP":
      return buildAdpCsv(rows);
    case "GUSTO":
      return buildGustoCsv(rows);
    case "QUICKBOOKS":
      return buildQuickBooksCsv(rows);
    case "PAYCHEX":
      return buildPaychexCsv(rows);
    case "STANDARD":
    default:
      return buildStandardCsv(rows);
  }
}

export function buildPayrollFilename(
  periodStart: string,
  periodEnd: string,
  format: PayrollExportFormat
): string {
  const slug = format.toLowerCase();
  return `olog-payroll_${slug}_${periodStart}_to_${periodEnd}.csv`;
}
