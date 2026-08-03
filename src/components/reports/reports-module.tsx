"use client";

import { BarChart3, Download, RefreshCw } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { apiClient } from "@/lib/api/client";
import { formatAppDate, formatAppTime } from "@/lib/format/date";
import { formatMoney } from "@/lib/payroll/calculate";
import type { DepartmentRecord } from "@/lib/departments/types";
import type { LocationRecord } from "@/lib/locations/types";
import type { AttendanceReportResult } from "@/lib/reports/attendance";
import type { AttendanceSummaryReportResult } from "@/lib/reports/attendance-summary";
import type { DocumentExpiryReportResponse } from "@/lib/reports/types";
import {
  DOCUMENT_EXPIRY_BUCKET_LABELS,
  type DocumentExpiryBucket,
} from "@/lib/reports/types";
import type { LaborCostReportResult } from "@/lib/reports/labor-cost";
import type { LateNoShowReportResult } from "@/lib/reports/late-no-show";
import type { LeaveBalancesReportResult } from "@/lib/reports/leave-balances";
import type { LeaveTakenReportResult } from "@/lib/reports/leave-taken";
import type { FleetMaintenanceReportResult } from "@/lib/reports/fleet-maintenance";
import type { InServiceDaysReportResult } from "@/lib/reports/in-service-days";
import type { LicenseComplianceReportResult } from "@/lib/reports/license-compliance";
import {
  MILEAGE_ALERT_BAND_CLASSES,
  MILEAGE_ALERT_BAND_LABELS,
  MILEAGE_ALERT_BAND_ROW_CLASSES,
  type MileageAlertBand,
} from "@/lib/fleet/mileage-alert-band";
import type { OvertimeSummaryReportResult } from "@/lib/reports/overtime-summary";
import type { ScheduleCostVarianceReportResult } from "@/lib/reports/schedule-cost-variance";
import type { TimesheetDetailsReportResult } from "@/lib/reports/timesheet-details";
import { LEAVE_TYPE_LABELS } from "@/lib/leave/types";
import {
  LICENSE_BUCKET_LABELS,
  type LicenseComplianceBucket,
} from "@/lib/reports/types";
import { formatHours } from "@/lib/timesheets/types";
import { cn } from "@/lib/utils";

type ReportTab =
  | "attendance"
  | "attendance-summary"
  | "late-no-show"
  | "labor"
  | "schedule-variance"
  | "timesheet-details"
  | "overtime-summary"
  | "leave-taken"
  | "leave-balances"
  | "license"
  | "document-expiry"
  | "fleet-maintenance"
  | "in-service-days";

const REPORT_TABS: { value: ReportTab; label: string }[] = [
  { value: "attendance", label: "Attendance Detail" },
  { value: "attendance-summary", label: "Attendance Summary" },
  { value: "late-no-show", label: "Late & No-Show" },
  { value: "labor", label: "Labor Cost" },
  { value: "schedule-variance", label: "Schedule vs Actual" },
  { value: "timesheet-details", label: "Timesheet Details" },
  { value: "overtime-summary", label: "Overtime Summary" },
  { value: "leave-taken", label: "Leave Taken" },
  { value: "leave-balances", label: "Leave Balances" },
  { value: "license", label: "License Compliance" },
  { value: "document-expiry", label: "Document Expiry" },
  { value: "fleet-maintenance", label: "Fleet Maintenance" },
  { value: "in-service-days", label: "In-Service Days" },
];

const SNAPSHOT_TABS = new Set<ReportTab>([
  "license",
  "leave-balances",
  "document-expiry",
  "fleet-maintenance",
  "in-service-days",
]);

type ReportsModuleProps = {
  defaultStartDate: string;
  defaultEndDate: string;
  tenantName: string | null;
  locations: LocationRecord[];
  departments: DepartmentRecord[];
};

const LICENSE_BUCKET_STYLES: Record<LicenseComplianceBucket, string> = {
  EXPIRED: "bg-red-50 text-red-800",
  WITHIN_30_DAYS: "bg-red-50/80 text-red-700",
  WITHIN_60_DAYS: "bg-amber-50 text-amber-800",
  WITHIN_90_DAYS: "bg-yellow-50 text-yellow-800",
  VALID: "bg-emerald-50 text-emerald-800",
};

const PUNCTUALITY_STYLES: Record<string, string> = {
  "On Time": "bg-emerald-50 text-emerald-800",
  Late: "bg-amber-50 text-amber-800",
  Absent: "bg-red-50 text-red-700",
  "Not Clocked In": "bg-orange-50 text-orange-800",
  Unscheduled: "bg-slate-100 text-slate-600",
  Off: "bg-slate-100 text-slate-600",
};

const GEOFENCE_STYLES: Record<string, string> = {
  IN_BOUNDS: "bg-emerald-50 text-emerald-800",
  OUT_OF_BOUNDS: "bg-red-50 text-red-700",
  LOCATION_UNKNOWN: "bg-amber-50 text-amber-800",
  NOT_APPLICABLE: "bg-slate-100 text-slate-600",
};

const DOCUMENT_EXPIRY_BUCKET_STYLES: Record<DocumentExpiryBucket, string> = {
  EXPIRED: "bg-red-50 text-red-800",
  WITHIN_30_DAYS: "bg-red-50/80 text-red-700",
  WITHIN_60_DAYS: "bg-amber-50 text-amber-800",
  WITHIN_90_DAYS: "bg-yellow-50 text-yellow-800",
};

export function ReportsModule({
  defaultStartDate,
  defaultEndDate,
  tenantName,
  locations,
  departments,
}: ReportsModuleProps) {
  const [tab, setTab] = useState<ReportTab>("attendance");
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [endDate, setEndDate] = useState(defaultEndDate);
  const [locationId, setLocationId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [attendance, setAttendance] = useState<AttendanceReportResult | null>(null);
  const [attendanceSummary, setAttendanceSummary] =
    useState<AttendanceSummaryReportResult | null>(null);
  const [lateNoShow, setLateNoShow] = useState<LateNoShowReportResult | null>(null);
  const [labor, setLabor] = useState<LaborCostReportResult | null>(null);
  const [scheduleVariance, setScheduleVariance] =
    useState<ScheduleCostVarianceReportResult | null>(null);
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalancesReportResult | null>(null);
  const [leaveTaken, setLeaveTaken] = useState<LeaveTakenReportResult | null>(null);
  const [timesheetDetails, setTimesheetDetails] =
    useState<TimesheetDetailsReportResult | null>(null);
  const [overtimeSummary, setOvertimeSummary] =
    useState<OvertimeSummaryReportResult | null>(null);
  const [license, setLicense] = useState<LicenseComplianceReportResult | null>(null);
  const [documentExpiry, setDocumentExpiry] =
    useState<DocumentExpiryReportResponse | null>(null);
  const [fleetMaintenance, setFleetMaintenance] =
    useState<FleetMaintenanceReportResult | null>(null);
  const [inServiceDays, setInServiceDays] =
    useState<InServiceDaysReportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const scopeQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (locationId) params.set("locationId", locationId);
    if (departmentId) params.set("departmentId", departmentId);
    const query = params.toString();
    return query ? `&${query}` : "";
  }, [departmentId, locationId]);

  const periodLabel = useMemo(() => {
    if (!startDate || !endDate) return "";
    return `${formatAppDate(`${startDate}T12:00:00`)} – ${formatAppDate(`${endDate}T12:00:00`)}`;
  }, [endDate, startDate]);

  const loadAttendance = useCallback(async () => {
    const data = await apiClient<{ report: AttendanceReportResult }>(
      `/api/v1/reports/attendance?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}${scopeQuery}`
    );
    setAttendance(data.report);
  }, [endDate, scopeQuery, startDate]);

  const loadAttendanceSummary = useCallback(async () => {
    const data = await apiClient<{ report: AttendanceSummaryReportResult }>(
      `/api/v1/reports/attendance-summary?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}${scopeQuery}`
    );
    setAttendanceSummary(data.report);
  }, [endDate, scopeQuery, startDate]);

  const loadLateNoShow = useCallback(async () => {
    const data = await apiClient<{ report: LateNoShowReportResult }>(
      `/api/v1/reports/late-no-show?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}${scopeQuery}`
    );
    setLateNoShow(data.report);
  }, [endDate, scopeQuery, startDate]);

  const loadLabor = useCallback(async () => {
    const data = await apiClient<{ report: LaborCostReportResult }>(
      `/api/v1/reports/labor-cost?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}${scopeQuery}`
    );
    setLabor(data.report);
  }, [endDate, scopeQuery, startDate]);

  const loadScheduleVariance = useCallback(async () => {
    const data = await apiClient<{ report: ScheduleCostVarianceReportResult }>(
      `/api/v1/reports/schedule-cost-variance?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}${scopeQuery}`
    );
    setScheduleVariance(data.report);
  }, [endDate, scopeQuery, startDate]);

  const loadTimesheetDetails = useCallback(async () => {
    const data = await apiClient<{ report: TimesheetDetailsReportResult }>(
      `/api/v1/reports/timesheet-details?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}${scopeQuery}`
    );
    setTimesheetDetails(data.report);
  }, [endDate, scopeQuery, startDate]);

  const loadOvertimeSummary = useCallback(async () => {
    const data = await apiClient<{ report: OvertimeSummaryReportResult }>(
      `/api/v1/reports/overtime-summary?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}${scopeQuery}`
    );
    setOvertimeSummary(data.report);
  }, [endDate, scopeQuery, startDate]);

  const loadLeaveTaken = useCallback(async () => {
    const data = await apiClient<{ report: LeaveTakenReportResult }>(
      `/api/v1/reports/leave-taken?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}${scopeQuery}`
    );
    setLeaveTaken(data.report);
  }, [endDate, scopeQuery, startDate]);

  const loadLeaveBalances = useCallback(async () => {
    const data = await apiClient<{ report: LeaveBalancesReportResult }>(
      "/api/v1/reports/leave-balances"
    );
    setLeaveBalances(data.report);
  }, []);

  const loadLicense = useCallback(async () => {
    const data = await apiClient<{ report: LicenseComplianceReportResult }>(
      "/api/v1/reports/license-compliance"
    );
    setLicense(data.report);
  }, []);

  const loadDocumentExpiry = useCallback(async () => {
    const data = await apiClient<{ report: DocumentExpiryReportResponse }>(
      "/api/v1/reports/document-expiry"
    );
    setDocumentExpiry(data.report);
  }, []);

  const loadFleetMaintenance = useCallback(async () => {
    const data = await apiClient<FleetMaintenanceReportResult>(
      "/api/v1/reports/fleet-maintenance"
    );
    setFleetMaintenance(data);
  }, []);

  const loadInServiceDays = useCallback(async () => {
    const data = await apiClient<InServiceDaysReportResult>(
      "/api/v1/reports/in-service-days"
    );
    setInServiceDays(data);
  }, []);

  const loadActiveReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (tab === "attendance") await loadAttendance();
      if (tab === "attendance-summary") await loadAttendanceSummary();
      if (tab === "late-no-show") await loadLateNoShow();
      if (tab === "labor") await loadLabor();
      if (tab === "schedule-variance") await loadScheduleVariance();
      if (tab === "timesheet-details") await loadTimesheetDetails();
      if (tab === "overtime-summary") await loadOvertimeSummary();
      if (tab === "leave-taken") await loadLeaveTaken();
      if (tab === "leave-balances") await loadLeaveBalances();
      if (tab === "license") await loadLicense();
      if (tab === "document-expiry") await loadDocumentExpiry();
      if (tab === "fleet-maintenance") await loadFleetMaintenance();
      if (tab === "in-service-days") await loadInServiceDays();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report.");
    } finally {
      setLoading(false);
    }
  }, [
    loadAttendance,
    loadAttendanceSummary,
    loadDocumentExpiry,
    loadFleetMaintenance,
    loadInServiceDays,
    loadLateNoShow,
    loadLabor,
    loadLeaveBalances,
    loadLeaveTaken,
    loadLicense,
    loadOvertimeSummary,
    loadScheduleVariance,
    loadTimesheetDetails,
    tab,
  ]);

  const downloadCsv = useCallback(async () => {
    setError("");
    try {
      const datedPath = (base: string) =>
        `${base}?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}${scopeQuery}&format=csv`;

      const path =
        tab === "attendance"
          ? datedPath("/api/v1/reports/attendance")
          : tab === "attendance-summary"
            ? datedPath("/api/v1/reports/attendance-summary")
            : tab === "late-no-show"
              ? datedPath("/api/v1/reports/late-no-show")
              : tab === "labor"
                ? datedPath("/api/v1/reports/labor-cost")
                : tab === "schedule-variance"
                  ? datedPath("/api/v1/reports/schedule-cost-variance")
                  : tab === "timesheet-details"
                    ? datedPath("/api/v1/reports/timesheet-details")
                    : tab === "overtime-summary"
                      ? datedPath("/api/v1/reports/overtime-summary")
                      : tab === "leave-taken"
                        ? datedPath("/api/v1/reports/leave-taken")
                        : tab === "leave-balances"
                          ? "/api/v1/reports/leave-balances?format=csv"
                          : tab === "document-expiry"
                            ? "/api/v1/reports/document-expiry?format=csv"
                            : tab === "fleet-maintenance"
                              ? "/api/v1/reports/fleet-maintenance?format=csv"
                              : tab === "in-service-days"
                                ? "/api/v1/reports/in-service-days?format=csv"
                                : "/api/v1/reports/license-compliance?format=csv";

      const response = await fetch(path, { credentials: "include" });
      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? "CSV download failed.");
      }

      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition");
      const filenameMatch = disposition?.match(/filename="([^"]+)"/);
      const filename = filenameMatch?.[1] ?? "olog-report.csv";

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV download failed.");
    }
  }, [departmentId, endDate, locationId, scopeQuery, startDate, tab]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <BarChart3 className="h-6 w-6 text-orange" />
          <h2 className="text-2xl font-bold tracking-tight text-navy">Operations Reports</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {tenantName
            ? `Compliance and labor analytics for ${tenantName} — all data scoped to your company.`
            : "Attendance, labor cost, leave balances, and compliance reports for your tenant."}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {REPORT_TABS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={cn(
              "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              tab === value ? "bg-navy text-white" : "bg-muted/60 text-navy hover:bg-muted"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {!SNAPSHOT_TABS.has(tab) ? (
        <div className="flex flex-wrap items-end gap-4 rounded-xl border border-border bg-white p-4 shadow-sm">
          <label className="block text-sm">
            <span className="font-medium text-navy">Start date</span>
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="mt-1 block rounded-lg border border-border px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-navy">End date</span>
            <input
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="mt-1 block rounded-lg border border-border px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-navy">Location</span>
            <select
              value={locationId}
              onChange={(event) => setLocationId(event.target.value)}
              className="mt-1 block min-w-[10rem] rounded-lg border border-border px-3 py-2 text-sm"
            >
              <option value="">All locations</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium text-navy">Department</span>
            <select
              value={departmentId}
              onChange={(event) => setDepartmentId(event.target.value)}
              className="mt-1 block min-w-[10rem] rounded-lg border border-border px-3 py-2 text-sm"
            >
              <option value="">All departments</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </label>
          {periodLabel ? (
            <p className="text-sm text-muted-foreground">Range: {periodLabel}</p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void loadActiveReport()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
        >
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          {loading ? "Loading…" : "Run report"}
        </button>
        <button
          type="button"
          onClick={() => void downloadCsv()}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-muted/50"
        >
          <Download className="h-4 w-4" />
          Download CSV
        </button>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {tab === "attendance" && attendance ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <SummaryCard label="Scheduled" value={String(attendance.summary.scheduledShifts)} />
            <SummaryCard label="On time" value={String(attendance.summary.onTime)} />
            <SummaryCard label="Late" value={String(attendance.summary.late)} />
            <SummaryCard label="Absent / incomplete" value={String(attendance.summary.absent + attendance.summary.incomplete)} />
          </div>
          <ReportTable
            emptyMessage="No scheduled shifts in this date range."
            headers={["Date", "Employee", "Status", "Geofence", "Late (min)", "Clock in", "Hours"]}
            rows={attendance.rows.map((row) => [
              row.date,
              `${row.employeeName} (${row.employeeCode})`,
              <span
                key={`${row.date}-${row.employeeId}-status`}
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  PUNCTUALITY_STYLES[row.punctualityLabel] ?? "bg-slate-100 text-slate-700"
                )}
              >
                {row.punctualityLabel}
              </span>,
              row.geofenceStatus ? (
                <span
                  key={`${row.date}-${row.employeeId}-geofence`}
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-semibold",
                    GEOFENCE_STYLES[row.geofenceStatus] ?? "bg-slate-100 text-slate-700"
                  )}
                  title={
                    row.distanceMeters != null
                      ? `${row.distanceMeters}m from site`
                      : undefined
                  }
                >
                  {row.geofenceStatus === "IN_BOUNDS"
                    ? "IN_BOUNDS"
                    : row.geofenceStatus === "OUT_OF_BOUNDS"
                      ? "OUT_OF_BOUNDS"
                      : row.geofenceLabel}
                </span>
              ) : (
                "—"
              ),
              row.latenessMinutes ?? "—",
              row.clockIn ? formatAppTime(row.clockIn) : "—",
              row.hoursWorked,
            ])}
          />
        </div>
      ) : null}

      {tab === "attendance-summary" && attendanceSummary ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SummaryCard label="Employees" value={String(attendanceSummary.summary.employees)} />
            <SummaryCard label="Scheduled" value={String(attendanceSummary.summary.scheduledShifts)} />
            <SummaryCard label="On time" value={String(attendanceSummary.summary.onTime)} />
            <SummaryCard label="Late" value={String(attendanceSummary.summary.late)} />
            <SummaryCard
              label="Hours worked"
              value={attendanceSummary.summary.hoursWorkedLabel}
            />
          </div>
          <ReportTable
            emptyMessage="No attendance data in this date range."
            headers={[
              "Employee",
              "Scheduled",
              "On time",
              "Late",
              "Absent",
              "Incomplete",
              "Hours",
            ]}
            rows={attendanceSummary.rows.map((row) => [
              `${row.employeeName} (${row.employeeCode})`,
              row.scheduledShifts,
              row.onTime,
              row.late,
              row.absent,
              row.incomplete,
              row.hoursWorkedLabel,
            ])}
          />
        </div>
      ) : null}

      {tab === "late-no-show" && lateNoShow ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <SummaryCard label="Late" value={String(lateNoShow.summary.late)} />
            <SummaryCard label="Absent" value={String(lateNoShow.summary.absent)} />
            <SummaryCard label="Not clocked in" value={String(lateNoShow.summary.incomplete)} />
            <SummaryCard
              label="Avg lateness"
              value={
                lateNoShow.summary.avgLatenessMinutes != null
                  ? `${lateNoShow.summary.avgLatenessMinutes}m`
                  : "—"
              }
            />
          </div>
          <ReportTable
            emptyMessage="No late arrivals or absences in this date range."
            headers={["Date", "Employee", "Status", "Scheduled", "Clock in", "Late (min)"]}
            rows={lateNoShow.rows.map((row) => [
              row.date,
              `${row.employeeName} (${row.employeeCode})`,
              <span
                key={`${row.date}-${row.employeeId}-status`}
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  PUNCTUALITY_STYLES[row.statusLabel] ?? "bg-slate-100 text-slate-700"
                )}
              >
                {row.statusLabel}
              </span>,
              row.scheduledStart ? formatAppTime(row.scheduledStart) : "—",
              row.clockIn ? formatAppTime(row.clockIn) : "—",
              row.latenessMinutes ?? "—",
            ])}
          />
        </div>
      ) : null}

      {tab === "labor" && labor ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SummaryCard label="Regular hours" value={formatHours(labor.totals.regularHours)} />
            <SummaryCard label="Overtime hours" value={formatHours(labor.totals.overtimeHours)} />
            <SummaryCard label="Double-time hours" value={formatHours(labor.totals.doubleTimeHours)} />
            <SummaryCard label="Holiday hours" value={formatHours(labor.totals.holidayHours)} />
            <SummaryCard label="Est. gross pay" value={formatMoney(labor.totals.estimatedGrossPay)} />
          </div>
          <ReportTable
            emptyMessage="No approved or exported timesheets overlap this date range."
            headers={[
              "Employee",
              "Regular",
              "OT",
              "DT",
              "Holiday",
              "Hourly rate",
              "Est. gross",
            ]}
            rows={labor.rows.map((row) => [
              `${row.employeeName} (${row.employeeCode})`,
              formatHours(row.regularHours),
              formatHours(row.overtimeHours),
              formatHours(row.doubleTimeHours),
              formatHours(row.holidayHours),
              formatMoney(row.hourlyRate),
              formatMoney(row.estimatedGrossPay),
            ])}
          />
        </div>
      ) : null}

      {tab === "schedule-variance" && scheduleVariance ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <SummaryCard
              label="Scheduled cost"
              value={formatMoney(scheduleVariance.totals.scheduledCost)}
            />
            <SummaryCard
              label="Actual cost"
              value={formatMoney(scheduleVariance.totals.actualCost)}
            />
            <SummaryCard
              label="Variance"
              value={formatMoney(scheduleVariance.totals.varianceCost)}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Scheduled cost uses shift hours × hourly rate. Actual cost uses approved/exported
            timesheets (includes overtime and holiday pay).
          </p>
          <ReportTable
            emptyMessage="No scheduled shifts or approved timesheets in this date range."
            headers={[
              "Employee",
              "Sched. hours",
              "Sched. cost",
              "Actual hours",
              "Actual cost",
              "Variance",
            ]}
            rows={scheduleVariance.rows.map((row) => [
              `${row.employeeName} (${row.employeeCode})`,
              formatHours(row.scheduledHours),
              formatMoney(row.scheduledCost),
              formatHours(row.actualHours),
              formatMoney(row.actualCost),
              formatMoney(row.varianceCost),
            ])}
          />
        </div>
      ) : null}

      {tab === "leave-balances" && leaveBalances ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(["PTO", "SICK", "VACATION", "PERSONAL"] as const).map((leaveType) => (
              <SummaryCard
                key={leaveType}
                label={`${LEAVE_TYPE_LABELS[leaveType]} available`}
                value={`${leaveBalances.summary[leaveType].available.toFixed(1)}h`}
              />
            ))}
          </div>
          <ReportTable
            emptyMessage="No active employees with leave balances."
            headers={["Employee", "Type", "Allocated", "Used", "Available", "Pending"]}
            rows={leaveBalances.rows.map((row) => [
              `${row.employeeName} (${row.employeeCode})`,
              row.leaveTypeLabel,
              `${row.allocated.toFixed(1)}h`,
              `${row.used.toFixed(1)}h`,
              `${row.available.toFixed(1)}h`,
              row.pendingHours > 0 ? `${row.pendingHours.toFixed(1)}h` : "—",
            ])}
          />
        </div>
      ) : null}

      {tab === "license" && license ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            {(
              [
                "EXPIRED",
                "WITHIN_30_DAYS",
                "WITHIN_60_DAYS",
                "WITHIN_90_DAYS",
              ] as LicenseComplianceBucket[]
            ).map((bucket) => (
              <SummaryCard
                key={bucket}
                label={LICENSE_BUCKET_LABELS[bucket]}
                value={String(license.summary[bucket])}
              />
            ))}
          </div>
          <ReportTable
            emptyMessage="No driver licenses expiring within 90 days."
            headers={["Employee", "License", "Expiration", "Status", "Days left"]}
            rows={license.rows.map((row) => [
              `${row.employeeName} (${row.employeeCode})`,
              row.driverLicense,
              row.expirationLabel,
              <span
                key={`${row.employeeId}-bucket`}
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  LICENSE_BUCKET_STYLES[row.bucket]
                )}
              >
                {row.bucketLabel}
              </span>,
              row.daysUntilExpiration,
            ])}
          />
        </div>
      ) : null}

      {tab === "document-expiry" && documentExpiry ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            {(
              [
                "EXPIRED",
                "WITHIN_30_DAYS",
                "WITHIN_60_DAYS",
                "WITHIN_90_DAYS",
              ] as DocumentExpiryBucket[]
            ).map((bucket) => (
              <SummaryCard
                key={bucket}
                label={DOCUMENT_EXPIRY_BUCKET_LABELS[bucket]}
                value={String(documentExpiry.summary[bucket])}
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Approved employee documents with expiration dates within 90 days.
          </p>
          <ReportTable
            emptyMessage="No approved documents expiring within 90 days."
            headers={["Employee", "Document", "Category", "Expires", "Status", "Days left"]}
            rows={documentExpiry.rows.map((row) => [
              `${row.employeeName} (${row.employeeCode})`,
              row.title,
              row.category,
              formatAppDate(row.expiresAt),
              <span
                key={`${row.id}-bucket`}
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  DOCUMENT_EXPIRY_BUCKET_STYLES[row.bucket]
                )}
              >
                {DOCUMENT_EXPIRY_BUCKET_LABELS[row.bucket]}
              </span>,
              row.daysUntilExpiration,
            ])}
          />
        </div>
      ) : null}

      {tab === "in-service-days" && inServiceDays ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard
              label="Vehicles"
              value={String(inServiceDays.summary.vehicleCount)}
            />
            <SummaryCard
              label="Total in-service days"
              value={String(inServiceDays.summary.totalInServiceDays)}
            />
            <SummaryCard
              label="Grounded inactive days"
              value={String(inServiceDays.summary.totalGroundedInactiveDays)}
            />
            <SummaryCard
              label="Missing in-service date"
              value={String(inServiceDays.summary.missingInServiceDate)}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            In-service days = days since in-service date (or onboard/received date) minus all
            days spent in Grounded (inactive). Grouped by vendor in the table.
          </p>
          <ReportTable
            emptyMessage="No vehicles found for this company."
            headers={[
              "Unit",
              "Vendor",
              "Status",
              "In-service date",
              "Lifespan days",
              "Grounded inactive",
              "In-service days",
            ]}
            rows={inServiceDays.rows.map((row) => [
              row.unitNumber,
              row.vendorName || "—",
              row.statusLabel,
              row.inServiceAt ? formatAppDate(row.inServiceAt) : "—",
              row.lifespanDays,
              row.groundedInactiveDays,
              <span key={`${row.vehicleId}-isd`} className="font-semibold text-navy">
                {row.inServiceDays}
              </span>,
            ])}
          />
        </div>
      ) : null}

      {tab === "fleet-maintenance" && fleetMaintenance ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SummaryCard
              label="Total services"
              value={String(fleetMaintenance.summary.totalServices)}
            />
            {(["GREEN", "BLUE", "YELLOW", "RED"] as MileageAlertBand[]).map((band) => (
              <SummaryCard
                key={band}
                label={MILEAGE_ALERT_BAND_LABELS[band]}
                value={String(fleetMaintenance.summary.byMileageBand[band])}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {(["GREEN", "BLUE", "YELLOW", "RED"] as MileageAlertBand[]).map((band) => (
              <span
                key={band}
                className={cn(
                  "rounded-full px-2.5 py-1 font-semibold",
                  MILEAGE_ALERT_BAND_CLASSES[band]
                )}
              >
                {MILEAGE_ALERT_BAND_LABELS[band]}
              </span>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Color is based on miles remaining until service is due. Download CSV for the full
            export.
          </p>
          <ReportTable
            emptyMessage="No vehicles with maintenance profiles and mileage data yet."
            headers={[
              "Unit",
              "Vehicle",
              "Profile",
              "Service",
              "Due @ mi",
              "Remaining",
              "Mileage alert",
              "Priority",
            ]}
            rowClassNames={fleetMaintenance.rows.map(
              (row) => MILEAGE_ALERT_BAND_ROW_CLASSES[row.mileageBand]
            )}
            rows={fleetMaintenance.rows.map((row) => [
              row.unitNumber,
              [row.make, row.model, row.year].filter(Boolean).join(" ") || "—",
              row.profileName ?? "—",
              row.serviceName,
              row.dueAtMileage.toLocaleString(),
              row.milesRemaining.toLocaleString(),
              <span
                key={`${row.vehicleId}-${row.serviceName}-band`}
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  MILEAGE_ALERT_BAND_CLASSES[row.mileageBand]
                )}
              >
                {row.mileageBandLabel}
              </span>,
              row.alertLevelLabel,
            ])}
          />
        </div>
      ) : null}

      {tab === "timesheet-details" && timesheetDetails ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard label="Entries" value={String(timesheetDetails.summary.entries)} />
            <SummaryCard label="Employees" value={String(timesheetDetails.summary.employees)} />
            <SummaryCard
              label="Total hours"
              value={formatHours(timesheetDetails.summary.totalHours)}
            />
            <SummaryCard
              label="Overtime hours"
              value={formatHours(
                timesheetDetails.summary.overtimeHours +
                  timesheetDetails.summary.doubleTimeHours
              )}
            />
          </div>
          <ReportTable
            emptyMessage="No approved timesheet entries in this date range."
            headers={["Date", "Employee", "Regular", "OT", "DT", "Holiday", "Total", "Location"]}
            rows={timesheetDetails.rows.map((row) => [
              row.date,
              `${row.employeeName} (${row.employeeCode})`,
              formatHours(row.regularHours),
              formatHours(row.overtimeHours),
              formatHours(row.doubleTimeHours),
              formatHours(row.holidayHours),
              formatHours(row.totalHours),
              row.locationName ?? "—",
            ])}
          />
        </div>
      ) : null}

      {tab === "overtime-summary" && overtimeSummary ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard
              label="Overtime hours"
              value={formatHours(overtimeSummary.totals.overtimeHours)}
            />
            <SummaryCard
              label="Double-time hours"
              value={formatHours(overtimeSummary.totals.doubleTimeHours)}
            />
            <SummaryCard
              label="Total hours"
              value={formatHours(overtimeSummary.totals.totalHours)}
            />
            <SummaryCard
              label="OT share"
              value={`${overtimeSummary.totals.overtimeSharePercent.toFixed(1)}%`}
            />
          </div>
          <ReportTable
            emptyMessage="No overtime recorded in this date range."
            headers={["Employee", "Regular", "OT", "DT", "Total", "OT share"]}
            rows={overtimeSummary.rows.map((row) => [
              `${row.employeeName} (${row.employeeCode})`,
              formatHours(row.regularHours),
              formatHours(row.overtimeHours),
              formatHours(row.doubleTimeHours),
              formatHours(row.totalHours),
              `${row.overtimeSharePercent.toFixed(1)}%`,
            ])}
          />
        </div>
      ) : null}

      {tab === "leave-taken" && leaveTaken ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <SummaryCard label="Approved requests" value={String(leaveTaken.summary.requests)} />
            <SummaryCard
              label="Total hours"
              value={formatHours(leaveTaken.summary.totalHours)}
            />
          </div>
          <ReportTable
            emptyMessage="No approved leave in this date range."
            headers={["Employee", "Type", "Start", "End", "Hours", "Reason"]}
            rows={leaveTaken.rows.map((row) => [
              `${row.employeeName} (${row.employeeCode})`,
              row.leaveTypeLabel,
              row.startDate,
              row.endDate,
              formatHours(row.totalHours),
              row.reason ?? "—",
            ])}
          />
        </div>
      ) : null}
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-bold text-navy">{value}</p>
    </div>
  );
}

function ReportTable({
  headers,
  rows,
  emptyMessage,
  rowClassNames,
}: {
  headers: string[];
  rows: (string | number | ReactNode)[][];
  emptyMessage: string;
  rowClassNames?: string[];
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="border-b border-border bg-muted/30">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-4 py-3 text-left font-semibold text-navy">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, index) => (
            <tr
              key={index}
              className={cn("hover:bg-muted/20", rowClassNames?.[index])}
            >
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-4 py-3 text-navy/90">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
