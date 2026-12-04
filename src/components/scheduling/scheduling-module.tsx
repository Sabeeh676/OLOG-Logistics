"use client";

import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { apiClient, ApiClientError } from "@/lib/api/client";
import { formatFullName } from "@/lib/employees/types";
import {
  formatAppMonthDay,
  formatAppShiftTimeRange,
  formatAppTime,
  formatAppWeekday,
  formatAppDateRange,
} from "@/lib/format/date";
import { AmazonRouteDemand } from "@/components/scheduling/amazon-route-demand";
import { useHydrated } from "@/hooks/use-hydrated";
import type { RouteBoard } from "@/lib/amazon-imports/operations";
import {
  getWeekDays,
  getWeekStart,
  isSameCalendarDay,
  serializeShift,
  SHIFT_STATUS_LABELS,
  SHIFT_STATUS_STYLES,
  shiftOccursOnDay,
  shiftToFormValues,
  dateTimeLocalToIso,
  toDateTimeLocalValue,
  type AssignableShiftEmployee,
  type ShiftFormValues,
  type ShiftRecord,
} from "@/lib/shifts/types";
import {
  DEFAULT_SHIFT_TYPE,
  SHIFT_DUTY_TYPES,
  shiftTypeClasses,
  shiftTypeShortLabel,
} from "@/lib/shifts/shift-types";
import {
  PAYDAY_WEEK_OT_THRESHOLD_HOURS,
  PAYDAY_WEEK_OT_THRESHOLD_MINUTES,
  ROLLING_7_DAY_MAX_HOURS,
  ROLLING_7_DAY_MAX_MINUTES,
} from "@/lib/shifts/hours-limits";
import { formatMinutesAsHours } from "@/lib/attendance/hours";
import { WorkSchedulesPanel } from "@/components/scheduling/work-schedules-panel";
import { ShiftTemplatesPanel } from "@/components/scheduling/shift-templates-panel";
import { ScheduleTimelineGrid } from "@/components/scheduling/schedule-timeline-grid";
import { ScheduleGanttGrid } from "@/components/scheduling/schedule-gantt-grid";
import { SchedulePublishDialog } from "@/components/scheduling/schedule-publish-dialog";
import {
  ShiftConflictBadges,
  ShiftConflictStripe,
} from "@/components/scheduling/shift-conflict-badges";
import {
  isShiftDraggable,
  moveShiftToDay,
} from "@/lib/shifts/drag-scheduling";
import type { AvailabilityRecord } from "@/lib/availability/types";
import type { LeaveRequestRecord } from "@/lib/leave/types";
import {
  buildShiftConflictMap,
  countLeaveOnDay,
  getOverlayBlocksForWeek,
  getShiftScheduleConflicts,
  overlaysForDay,
} from "@/lib/scheduling/calendar-overlays";
import type { SchedulingWorkOverrides } from "@/lib/scheduling/work-overrides.shared";
import { toSchedulingWorkOverrides } from "@/lib/scheduling/work-overrides.shared";
import {
  mergeAssignedHoursFromShifts,
  type EmployeeHoursSummaryMap,
} from "@/lib/scheduling/employee-hours-summary.shared";
import { EmployeeHoursMeta } from "@/components/scheduling/employee-hours-meta";
import type { WorkScheduleRecord } from "@/lib/shifts/work-schedule-types";
import type { ShiftTemplateRecord } from "@/lib/shift-templates/types";
import { cn } from "@/lib/utils";

type SchedulingModuleProps = {
  initialShifts: ShiftRecord[];
  initialWorkSchedules: WorkScheduleRecord[];
  initialShiftTemplates: ShiftTemplateRecord[];
  employees: AssignableShiftEmployee[];
  employeeRates: Record<string, number>;
  hoursByEmployeeId: EmployeeHoursSummaryMap;
  locations: { id: string; name: string }[];
  canManage: boolean;
  requireSchedulePublish: boolean;
  initialAvailability: AvailabilityRecord[];
  initialLeave: LeaveRequestRecord[];
  initialWorkedShiftIds: string[];
  initialWorkedDayKeys: string[];
  tenantName: string | null;
  initialWeekAnchor: string;
  amazonRoutes: RouteBoard | null;
};

const EMPTY_FORM: ShiftFormValues = {
  startTime: "",
  endTime: "",
  assignedEmployeeId: "",
  locationId: "",
  location: "",
  notes: "",
  shiftType: DEFAULT_SHIFT_TYPE,
};

function defaultFormValues(day?: Date, employeeId?: string | null): ShiftFormValues {
  const start = day ? new Date(day) : new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(9);
  const end = new Date(start);
  end.setHours(17);

  return {
    ...EMPTY_FORM,
    startTime: toDateTimeLocalValue(start),
    endTime: toDateTimeLocalValue(end),
    assignedEmployeeId: employeeId ?? "",
    shiftType: DEFAULT_SHIFT_TYPE,
  };
}

function normalizeShift(raw: Record<string, unknown>): ShiftRecord {
  const employee = raw.employee as Record<string, unknown> | null | undefined;

  return serializeShift({
    id: raw.id as string,
    tenantId: raw.tenantId as string,
    employeeId: (raw.assignedEmployeeId as string | null) ?? (raw.employeeId as string | null) ?? null,
    locationId: (raw.locationId as string | null) ?? null,
    startTime: new Date(raw.startTime as string),
    endTime: new Date(raw.endTime as string),
    status: raw.status as ShiftRecord["status"],
    locationName: (raw.location as string | null) ?? (raw.locationName as string | null) ?? null,
    notes: (raw.notes as string | null) ?? null,
    shiftType: (raw.shiftType as string | null) ?? null,
    breakMinutes: (raw.breakMinutes as number) ?? 0,
    isOpen: (raw.isOpen as boolean) ?? false,
    publishedAt: (raw.publishedAt as string | null)
      ? new Date(raw.publishedAt as string)
      : null,
    createdAt: new Date(raw.createdAt as string),
    updatedAt: new Date(raw.updatedAt as string),
    employee: employee
      ? {
          id: employee.id as string,
          firstName: employee.firstName as string,
          lastName: employee.lastName as string,
          employeeCode: employee.employeeCode as string,
        }
      : null,
  });
}

export function SchedulingModule({
  initialShifts,
  initialWorkSchedules,
  initialShiftTemplates,
  employees,
  employeeRates,
  hoursByEmployeeId: initialHoursByEmployeeId,
  locations,
  canManage,
  requireSchedulePublish,
  initialAvailability,
  initialLeave,
  initialWorkedShiftIds,
  initialWorkedDayKeys,
  tenantName,
  initialWeekAnchor,
  amazonRoutes,
}: SchedulingModuleProps) {
  const hydrated = useHydrated();
  const [shifts, setShifts] = useState(initialShifts);
  const [weekAnchor, setWeekAnchor] = useState(() => new Date(initialWeekAnchor));
  const [panelOpen, setPanelOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ShiftFormValues>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [copyingWeek, setCopyingWeek] = useState(false);
  const [publishingWeek, setPublishingWeek] = useState(false);
  const [publishDialogOpen, setPublishDialogOpen] = useState(false);
  const [scheduleView, setScheduleView] = useState<"gantt" | "timeline" | "cards">("gantt");
  const [ganttScope, setGanttScope] = useState<"day" | "week">("week");
  const [deleting, setDeleting] = useState(false);
  const [dayAnchor, setDayAnchor] = useState(() => new Date(initialWeekAnchor));
  const [employeeQuery, setEmployeeQuery] = useState("");
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [draggingShiftId, setDraggingShiftId] = useState<string | null>(null);
  const [dropTargetDay, setDropTargetDay] = useState<string | null>(null);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [ackDialog, setAckDialog] = useState<{
    warnings: Array<{ type: string; message: string }>;
    payload: Record<string, unknown>;
    editingId: string | null;
    mode: "save" | "reschedule";
  } | null>(null);
  const [blockDialog, setBlockDialog] = useState<string | null>(null);

  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);
  const weekStart = useMemo(() => getWeekStart(weekAnchor), [weekAnchor]);
  const weekEnd = useMemo(() => {
    const end = new Date(weekStart);
    end.setDate(end.getDate() + 7);
    return end;
  }, [weekStart]);

  const filteredEmployees = useMemo(() => {
    const query = employeeQuery.trim().toLowerCase();
    if (!query) return employees;
    return employees.filter((employee) => {
      const haystack = `${employee.label} ${employee.employeeCode}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [employeeQuery, employees]);

  const weekShifts = useMemo(
    () =>
      shifts.filter((shift) => {
        if (shift.status === "CANCELLED") return false;
        const start = new Date(shift.startTime);
        return start >= weekStart && start < weekEnd;
      }),
    [shifts, weekStart, weekEnd]
  );

  const weekLaborCost = useMemo(() => {
    let total = 0;
    for (const shift of weekShifts) {
      if (!shift.assignedEmployeeId) continue;
      const start = new Date(shift.startTime);
      const end = new Date(shift.endTime);
      const hours = Math.max(
        0,
        (end.getTime() - start.getTime()) / (1000 * 60 * 60) -
          (shift.breakMinutes ?? 0) / 60
      );
      const rate = employeeRates[shift.assignedEmployeeId] ?? 0;
      total += hours * rate;
    }
    return total;
  }, [employeeRates, weekShifts]);

  const weekDraftCount = useMemo(
    () => weekShifts.filter((shift) => shift.isDraft).length,
    [weekShifts]
  );

  const draftEmployeeIds = useMemo(() => {
    const ids = new Set<string>();
    for (const shift of weekShifts) {
      if (shift.isDraft && shift.assignedEmployeeId) {
        ids.add(shift.assignedEmployeeId);
      }
    }
    return [...ids];
  }, [weekShifts]);

  const workOverrides = useMemo<SchedulingWorkOverrides>(
    () =>
      toSchedulingWorkOverrides({
        workedShiftIds: initialWorkedShiftIds,
        workedDayKeys: initialWorkedDayKeys,
      }),
    [initialWorkedShiftIds, initialWorkedDayKeys]
  );

  const weekOverlayBlocks = useMemo(
    () =>
      getOverlayBlocksForWeek(
        weekDays,
        initialAvailability,
        initialLeave,
        workOverrides
      ),
    [weekDays, initialAvailability, initialLeave, workOverrides]
  );

  const conflictByShiftId = useMemo(
    () =>
      buildShiftConflictMap(
        weekShifts,
        initialAvailability,
        initialLeave,
        workOverrides
      ),
    [weekShifts, initialAvailability, initialLeave, workOverrides]
  );

  const weekConflictCount = conflictByShiftId.size;

  const hoursByEmployeeId = useMemo(
    () =>
      mergeAssignedHoursFromShifts(
        employees.map((employee) => employee.id),
        initialHoursByEmployeeId,
        shifts
      ),
    [employees, initialHoursByEmployeeId, shifts]
  );

  const formConflicts = useMemo(() => {
    if (!form.assignedEmployeeId || !form.startTime || !form.endTime) {
      return [];
    }
    const start = new Date(form.startTime);
    const end = new Date(form.endTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return [];
    }
    return getShiftScheduleConflicts(
      form.assignedEmployeeId,
      start,
      end,
      initialAvailability,
      initialLeave,
      { workOverrides }
    );
  }, [form, initialAvailability, initialLeave, workOverrides]);

  const refreshShifts = useCallback(async () => {
    const data = await apiClient<Record<string, unknown>[]>("/api/v1/shifts");
    setShifts(data.map(normalizeShift));
  }, []);

  function openCreate() {
    setEditingId(null);
    setForm(defaultFormValues());
    setError("");
    setPanelOpen(true);
  }

  function openCreateAtCell(employeeId: string | null, day: Date) {
    if (!canManage) return;
    setEditingId(null);
    setForm(defaultFormValues(day, employeeId));
    setError("");
    setPanelOpen(true);
  }

  function openEdit(shift: ShiftRecord) {
    const latest = shifts.find((row) => row.id === shift.id) ?? shift;
    setEditingId(latest.id);
    setForm(shiftToFormValues(latest));
    setError("");
    setPanelOpen(true);
  }

  function buildShiftPayloadFromForm(): Record<string, unknown> {
    return {
      startTime: dateTimeLocalToIso(form.startTime),
      endTime: dateTimeLocalToIso(form.endTime),
      assignedEmployeeId: form.assignedEmployeeId || null,
      locationId: form.locationId || null,
      location: form.location.trim() || undefined,
      notes: form.notes.trim() || undefined,
      shiftType: form.shiftType,
    };
  }

  function closePanel() {
    setPanelOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError("");
    setDeleting(false);
  }

  async function deleteShift() {
    if (!editingId || !canManage) return;
    const confirmed = window.confirm(
      "Delete this shift? It will be cancelled and removed from the schedule."
    );
    if (!confirmed) return;

    setError("");
    setDeleting(true);
    try {
      await apiClient(`/api/v1/shifts/${editingId}`, { method: "DELETE" });
      await refreshShifts();
      closePanel();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete shift.");
    } finally {
      setDeleting(false);
    }
  }

  async function saveShift(
    payload: Record<string, unknown>,
    editingShiftId: string | null,
    acknowledgments?: string[]
  ) {
    const body = {
      ...payload,
      ...(acknowledgments?.length
        ? { schedulingAcknowledgments: acknowledgments }
        : {}),
    };

    if (editingShiftId) {
      await apiClient(`/api/v1/shifts/${editingShiftId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
    } else {
      await apiClient("/api/v1/shifts", {
        method: "POST",
        body: JSON.stringify(body),
      });
    }
  }

  function complianceDetails(err: unknown): {
    code?: string;
    warnings?: Array<{ type: string; message: string }>;
  } | null {
    if (!(err instanceof ApiClientError)) return null;
    return (err.details as {
      code?: string;
      warnings?: Array<{ type: string; message: string }>;
    } | null) ?? null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);

    try {
      const selectedEmployee = employees.find(
        (employee) => employee.id === form.assignedEmployeeId
      );

      if (selectedEmployee && !selectedEmployee.compliant) {
        setError("Selected employee is non-compliant and cannot be assigned.");
        return;
      }

      const payload = buildShiftPayloadFromForm();

      await saveShift(payload, editingId);
      await refreshShifts();
      closePanel();
    } catch (err) {
      const details = complianceDetails(err);
      if (
        err instanceof ApiClientError &&
        err.status === 409 &&
        details?.code === "SCHEDULING_ACK_REQUIRED" &&
        details.warnings?.length
      ) {
        setAckDialog({
          warnings: details.warnings,
          payload: buildShiftPayloadFromForm(),
          editingId,
          mode: "save",
        });
        return;
      }
      if (
        err instanceof ApiClientError &&
        err.status === 400 &&
        details?.code === "SCHEDULING_HOURS_BLOCKED"
      ) {
        setBlockDialog(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to save shift");
    } finally {
      setSaving(false);
    }
  }

  async function confirmSchedulingAcknowledgment() {
    if (!ackDialog) return;
    setSaving(true);
    setError("");
    try {
      if (ackDialog.mode === "reschedule") {
        await apiClient(`/api/v1/shifts/${ackDialog.editingId}`, {
          method: "PATCH",
          body: JSON.stringify({
            ...ackDialog.payload,
            schedulingAcknowledgments: ackDialog.warnings.map(
              (warning) => warning.type
            ),
          }),
        });
      } else {
        await saveShift(
          ackDialog.payload,
          ackDialog.editingId,
          ackDialog.warnings.map((warning) => warning.type)
        );
        closePanel();
      }
      await refreshShifts();
      setAckDialog(null);
    } catch (err) {
      const details = complianceDetails(err);
      if (
        err instanceof ApiClientError &&
        err.status === 400 &&
        details?.code === "SCHEDULING_HOURS_BLOCKED"
      ) {
        setAckDialog(null);
        setBlockDialog(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to save shift");
    } finally {
      setSaving(false);
    }
  }

  async function updateShiftStatus(id: string, status: ShiftRecord["status"]) {
    setActionId(id);
    try {
      await apiClient(`/api/v1/shifts/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await refreshShifts();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update shift");
    } finally {
      setActionId(null);
    }
  }

  async function rescheduleShift(
    shiftId: string,
    times: { startTime: string; endTime: string }
  ) {
    setReschedulingId(shiftId);
    const payload = {
      startTime: times.startTime,
      endTime: times.endTime,
    };
    try {
      await apiClient(`/api/v1/shifts/${shiftId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      await refreshShifts();
    } catch (err) {
      const details = complianceDetails(err);
      if (
        err instanceof ApiClientError &&
        err.status === 409 &&
        details?.code === "SCHEDULING_ACK_REQUIRED" &&
        details.warnings?.length
      ) {
        setAckDialog({
          warnings: details.warnings,
          payload,
          editingId: shiftId,
          mode: "reschedule",
        });
        return;
      }
      if (
        err instanceof ApiClientError &&
        err.status === 400 &&
        details?.code === "SCHEDULING_HOURS_BLOCKED"
      ) {
        setBlockDialog(err.message);
        throw err;
      }
      alert(err instanceof Error ? err.message : "Failed to reschedule shift");
      throw err;
    } finally {
      setReschedulingId(null);
    }
  }

  async function handleCardDrop(targetDay: Date) {
    if (!draggingShiftId) return;

    const shift = shifts.find((row) => row.id === draggingShiftId);
    setDraggingShiftId(null);
    setDropTargetDay(null);

    if (!shift || !isShiftDraggable(shift.status)) return;

    const next = moveShiftToDay(shift, targetDay);
    if (
      next.startTime === shift.startTime &&
      next.endTime === shift.endTime
    ) {
      return;
    }

    await rescheduleShift(shift.id, next);
  }

  async function copyPreviousWeek() {
    if (
      !confirm(
        "Copy all shifts from the previous week into this week? Conflicting assignments will be skipped."
      )
    ) {
      return;
    }

    setCopyingWeek(true);
    try {
      const sourceWeekStart = new Date(weekStart);
      sourceWeekStart.setDate(sourceWeekStart.getDate() - 7);

      const result = await apiClient<{
        copied: number;
        skipped: number;
        warnings: string[];
      }>("/api/v1/shifts/copy-week", {
        method: "POST",
        body: JSON.stringify({
          sourceWeekStart: sourceWeekStart.toISOString(),
          targetWeekStart: weekStart.toISOString(),
        }),
      });

      await refreshShifts();
      const warningNote =
        result.warnings.length > 0 ? ` ${result.skipped} skipped.` : "";
      alert(`Copied ${result.copied} shift${result.copied === 1 ? "" : "s"}.${warningNote}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to copy week");
    } finally {
      setCopyingWeek(false);
    }
  }

  async function publishScheduleUpdates(employeeIds: string[] | null) {
    if (weekDraftCount === 0) {
      alert("No draft shifts in this week to publish.");
      return;
    }

    setPublishingWeek(true);
    try {
      const result = await apiClient<{
        published: number;
        employeeCount: number;
      }>("/api/v1/shifts/publish-week", {
        method: "POST",
        body: JSON.stringify({
          weekStart: weekStart.toISOString(),
          ...(employeeIds ? { employeeIds } : {}),
        }),
      });

      await refreshShifts();
      setPublishDialogOpen(false);
      alert(
        `Published ${result.published} shift${result.published === 1 ? "" : "s"}. ${result.employeeCount} employee${result.employeeCount === 1 ? "" : "s"} notified.`
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to publish schedule");
    } finally {
      setPublishingWeek(false);
    }
  }

  const weekLabel = formatAppDateRange(weekStart, new Date(weekEnd.getTime() - 1));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">Scheduling</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {canManage
              ? `Payday week runs Sunday–Saturday. Max ${60}h rolling 7 days (hard limit); over 40h or 5+ days/week requires acknowledgment.${tenantName ? ` ${tenantName}.` : ""}`
              : `View the team schedule${tenantName ? ` for ${tenantName}` : ""}.`}
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground transition-colors hover:bg-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
          >
            <Plus className="h-4 w-4" />
            Create Shift
          </button>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        {canManage
          ? "One schedule for the week — click a day/employee cell to add a shift, set duty type (Parcel, Training, Off, etc.), then publish when ready."
          : "Team schedule for the selected week."}
      </p>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={employeeQuery}
          onChange={(e) => setEmployeeQuery(e.target.value)}
          placeholder="Filter employees…"
          className="w-full rounded-lg border border-border bg-white py-2 pl-9 pr-3 text-sm text-navy placeholder:text-muted-foreground focus:border-orange focus:outline-none focus:ring-1 focus:ring-orange"
        />
      </div>
      {employeeQuery.trim() ? (
        <p className="text-xs text-muted-foreground">
          Showing {filteredEmployees.length} of {employees.length} employees
        </p>
      ) : null}

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-orange" />
              <div>
                <h3 className="text-lg font-semibold text-navy">Weekly Schedule</h3>
                {canManage && (
                  <p className="text-xs text-muted-foreground">
                    Scheduled labor: ${weekLaborCost.toFixed(2)}
                  </p>
                )}
                {canManage && requireSchedulePublish && weekDraftCount > 0 && (
                  <p className="text-xs text-amber-700">
                    {weekDraftCount} draft shift{weekDraftCount === 1 ? "" : "s"} — not visible to employees until published.
                  </p>
                )}
                {canManage && weekConflictCount > 0 && (
                  <p className="text-xs text-red-700">
                    {weekConflictCount} shift{weekConflictCount === 1 ? "" : "s"} conflict with leave or unavailability.
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canManage && requireSchedulePublish && (
                <button
                  type="button"
                  onClick={() => setPublishDialogOpen(true)}
                  disabled={publishingWeek || weekDraftCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-2 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {publishingWeek
                    ? "Publishing…"
                    : `Publish week${weekDraftCount > 0 ? ` (${weekDraftCount})` : ""}`}
                </button>
              )}
              {canManage && (
                <button
                  type="button"
                  onClick={() => void copyPreviousWeek()}
                  disabled={copyingWeek}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-navy hover:bg-muted disabled:opacity-60"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copyingWeek ? "Copying…" : "Copy prev week"}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (scheduleView === "gantt" && ganttScope === "day") {
                    const prev = new Date(dayAnchor);
                    prev.setDate(prev.getDate() - 1);
                    setDayAnchor(prev);
                    return;
                  }
                  const prev = new Date(weekAnchor);
                  prev.setDate(prev.getDate() - 7);
                  setWeekAnchor(prev);
                }}
                className="rounded-lg border border-border p-2 text-muted-foreground hover:bg-muted"
                aria-label="Previous period"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[10rem] text-center text-sm font-medium text-navy">
                {scheduleView === "gantt" && ganttScope === "day"
                  ? formatAppDateRange(dayAnchor, dayAnchor)
                  : weekLabel}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (scheduleView === "gantt" && ganttScope === "day") {
                    const next = new Date(dayAnchor);
                    next.setDate(next.getDate() + 1);
                    setDayAnchor(next);
                    return;
                  }
                  const next = new Date(weekAnchor);
                  next.setDate(next.getDate() + 7);
                  setWeekAnchor(next);
                }}
                className="rounded-lg border border-border p-2 text-muted-foreground hover:bg-muted"
                aria-label="Next period"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const today = new Date();
                  setWeekAnchor(today);
                  setDayAnchor(today);
                }}
                className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-navy hover:bg-muted"
              >
                Today
              </button>
            </div>
          </div>
          {canManage && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <span className="text-xs font-medium text-muted-foreground">View</span>
              <div className="inline-flex rounded-lg border border-border p-0.5">
                <button
                  type="button"
                  onClick={() => setScheduleView("gantt")}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium",
                    scheduleView === "gantt"
                      ? "bg-navy text-white"
                      : "text-muted-foreground hover:bg-muted"
                  )}
                >
                  Board
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleView("timeline")}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium",
                    scheduleView === "timeline"
                      ? "bg-navy text-white"
                      : "text-muted-foreground hover:bg-muted"
                  )}
                >
                  Timeline
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleView("cards")}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium",
                    scheduleView === "cards"
                      ? "bg-navy text-white"
                      : "text-muted-foreground hover:bg-muted"
                  )}
                >
                  Cards
                </button>
              </div>
              {scheduleView === "gantt" && (
                <div className="inline-flex rounded-lg border border-border p-0.5">
                  <button
                    type="button"
                    onClick={() => setGanttScope("week")}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-medium",
                      ganttScope === "week"
                        ? "bg-orange text-white"
                        : "text-muted-foreground hover:bg-muted"
                    )}
                  >
                    Week
                  </button>
                  <button
                    type="button"
                    onClick={() => setGanttScope("day")}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-medium",
                      ganttScope === "day"
                        ? "bg-orange text-white"
                        : "text-muted-foreground hover:bg-muted"
                    )}
                  >
                    Day
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <AmazonRouteDemand
          weekDays={
            scheduleView === "gantt" && ganttScope === "day" ? [dayAnchor] : weekDays
          }
          routes={amazonRoutes}
          canManage={canManage}
        />

        {scheduleView === "gantt" ? (
          <ScheduleGanttGrid
            scope={ganttScope}
            weekDays={weekDays}
            dayAnchor={dayAnchor}
            employees={filteredEmployees}
            shifts={weekShifts}
            hoursByEmployeeId={hoursByEmployeeId}
            conflictByShiftId={conflictByShiftId}
            canManage={canManage}
            hydrated={hydrated}
            onEditShift={openEdit}
            onCreateAtCell={canManage ? openCreateAtCell : undefined}
          />
        ) : scheduleView === "timeline" ? (
          <ScheduleTimelineGrid
            weekDays={weekDays}
            shifts={weekShifts}
            overlayBlocks={weekOverlayBlocks}
            conflictByShiftId={conflictByShiftId}
            canManage={canManage}
            hydrated={hydrated}
            savingShiftId={reschedulingId}
            onReschedule={rescheduleShift}
            onEditShift={openEdit}
          />
        ) : (
        <div className="grid gap-4 p-4 lg:grid-cols-7">
          {canManage && (
            <p className="lg:col-span-7 text-xs text-muted-foreground">
              Drag a shift card onto another day to move it (time of day is preserved).
            </p>
          )}
          {weekDays.map((day) => {
            const dayShifts = weekShifts.filter((shift) => shiftOccursOnDay(shift, day));
            const dayOverlays = overlaysForDay(day, weekOverlayBlocks);
            const leaveCount = countLeaveOnDay(day, initialLeave);
            const isToday = hydrated && isSameCalendarDay(day, new Date());
            const dayKey = day.toISOString();
            const isDropTarget = dropTargetDay === dayKey;

            return (
              <div
                key={dayKey}
                onDragOver={
                  canManage
                    ? (event) => {
                        event.preventDefault();
                        setDropTargetDay(dayKey);
                      }
                    : undefined
                }
                onDragLeave={
                  canManage
                    ? () => {
                        if (dropTargetDay === dayKey) setDropTargetDay(null);
                      }
                    : undefined
                }
                onDrop={
                  canManage
                    ? (event) => {
                        event.preventDefault();
                        void handleCardDrop(day);
                      }
                    : undefined
                }
                className={cn(
                  "min-h-[12rem] rounded-lg border border-border bg-canvas/40 p-3",
                  isToday && "border-orange/40 bg-orange/5",
                  isDropTarget && "border-orange bg-orange/10"
                )}
              >
                <div className="mb-3 border-b border-border pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {formatAppWeekday(day)}
                      </p>
                      <p className={cn("text-sm font-semibold", isToday ? "text-orange" : "text-navy")}>
                        {formatAppMonthDay(day)}
                      </p>
                    </div>
                    {canManage ? (
                      <button
                        type="button"
                        onClick={() => openCreateAtCell(null, day)}
                        className="rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold text-navy hover:bg-white"
                        title="Add shift on this day"
                      >
                        + Add
                      </button>
                    ) : null}
                  </div>
                  {canManage && leaveCount > 0 && (
                    <p className="mt-0.5 text-[10px] font-medium text-violet-700">
                      {leaveCount} on leave
                    </p>
                  )}
                </div>

                {canManage && dayOverlays.length > 0 && (
                  <div className="mb-2 space-y-1">
                    {dayOverlays.slice(0, 4).map((block) => (
                      <div
                        key={block.id}
                        className={cn(
                          "cursor-help rounded px-1.5 py-0.5 text-[10px] leading-tight",
                          block.kind === "leave"
                            ? "bg-violet-50 text-violet-800"
                            : "bg-slate-100 text-slate-700"
                        )}
                        title={
                          block.notes
                            ? `${block.employeeName}: ${block.label}\n${block.notes}`
                            : `${block.employeeName}: ${block.label}`
                        }
                      >
                        <span className="font-medium">{block.employeeName}</span>
                        {" · "}
                        {block.label}
                      </div>
                    ))}
                    {dayOverlays.length > 4 && (
                      <p className="text-[10px] text-muted-foreground">
                        +{dayOverlays.length - 4} more
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  {dayShifts.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No shifts</p>
                  ) : (
                    dayShifts.map((shift) => {
                      const shiftConflicts = conflictByShiftId.get(shift.id) ?? [];
                      return (
                      <div
                        key={shift.id}
                        title={
                          shiftConflicts.length > 0
                            ? shiftConflicts.map((c) => c.message).join("\n")
                            : undefined
                        }
                        draggable={canManage && isShiftDraggable(shift.status)}
                        onDragStart={
                          canManage && isShiftDraggable(shift.status)
                            ? (event) => {
                                event.dataTransfer.setData("text/shift-id", shift.id);
                                event.dataTransfer.effectAllowed = "move";
                                setDraggingShiftId(shift.id);
                              }
                            : undefined
                        }
                        onDragEnd={() => {
                          setDraggingShiftId(null);
                          setDropTargetDay(null);
                        }}
                        className={cn(
                          "rounded-md border bg-white p-2 shadow-sm",
                          shiftConflicts.length > 0 && "border-red-300 ring-1 ring-red-200",
                          canManage &&
                            isShiftDraggable(shift.status) &&
                            "cursor-grab active:cursor-grabbing",
                          draggingShiftId === shift.id && "opacity-50"
                        )}
                      >
                        <ShiftConflictStripe conflicts={shiftConflicts} />
                        <p className="text-xs font-medium text-navy">
                          {formatAppTime(shift.startTime)}
                          {" – "}
                          {formatAppTime(shift.endTime)}
                        </p>
                        <p className="mt-1">
                          <span
                            className={cn(
                              "inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold",
                              shiftTypeClasses(shift.shiftType).bgClass,
                              shiftTypeClasses(shift.shiftType).textClass
                            )}
                          >
                            {shiftTypeShortLabel(shift.shiftType)}
                          </span>
                        </p>
                        {shift.location && (
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {shift.location}
                          </p>
                        )}
                        <p className="mt-1 truncate text-xs text-navy">
                          {shift.employee
                            ? formatFullName(shift.employee.firstName, shift.employee.lastName)
                            : "Unassigned"}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          {shift.isDraft && (
                            <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                              Draft
                            </span>
                          )}
                          {shiftConflicts.length > 0 && (
                            <ShiftConflictBadges conflicts={shiftConflicts} size="sm" />
                          )}
                          <span
                            className={cn(
                              "inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium",
                              SHIFT_STATUS_STYLES[shift.status]
                            )}
                          >
                            {SHIFT_STATUS_LABELS[shift.status]}
                          </span>
                          {canManage && shift.status !== "COMPLETED" && (
                            <>
                              {shift.status === "UNASSIGNED" && shift.assignedEmployeeId && (
                                <button
                                  type="button"
                                  disabled={actionId === shift.id}
                                  onClick={() => updateShiftStatus(shift.id, "ASSIGNED")}
                                  className="text-[10px] font-medium text-blue-700 hover:underline disabled:opacity-60"
                                >
                                  Publish
                                </button>
                              )}
                              {shift.status === "ASSIGNED" && (
                                <button
                                  type="button"
                                  disabled={actionId === shift.id}
                                  onClick={() => updateShiftStatus(shift.id, "COMPLETED")}
                                  className="text-[10px] font-medium text-emerald-700 hover:underline disabled:opacity-60"
                                >
                                  Complete
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={actionId === shift.id}
                                onClick={() => openEdit(shift)}
                                className="text-[10px] font-medium text-navy hover:underline disabled:opacity-60"
                              >
                                Edit
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="border-b border-border p-4">
          <h3 className="text-lg font-semibold text-navy">All Shifts This Week</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-canvas/80 text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-semibold">When</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Location</th>
                <th className="px-4 py-3 font-semibold">Employee</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canManage && <th className="px-4 py-3 font-semibold">Conflicts</th>}
                {canManage && <th className="px-4 py-3 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {weekShifts.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 7 : 5}
                    className="px-4 py-10 text-center text-muted-foreground"
                  >
                    No shifts scheduled for this week.
                  </td>
                </tr>
              ) : (
                weekShifts.map((shift) => {
                  const shiftConflicts = conflictByShiftId.get(shift.id) ?? [];
                  return (
                  <tr
                    key={shift.id}
                    className="border-b border-border last:border-0 hover:bg-canvas/50"
                  >
                    <td className="px-4 py-3 font-medium text-navy">
                      {formatAppShiftTimeRange(shift.startTime, shift.endTime)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          shiftTypeClasses(shift.shiftType).bgClass,
                          shiftTypeClasses(shift.shiftType).textClass
                        )}
                      >
                        {shiftTypeShortLabel(shift.shiftType)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {shift.location || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {shift.employee
                        ? formatFullName(shift.employee.firstName, shift.employee.lastName)
                        : "Unassigned"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                          SHIFT_STATUS_STYLES[shift.status]
                        )}
                      >
                        {SHIFT_STATUS_LABELS[shift.status]}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-4 py-3 text-xs">
                        {shiftConflicts.length > 0 ? (
                          <ShiftConflictBadges conflicts={shiftConflicts} size="sm" />
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    )}
                    {canManage && (
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(shift)}
                            className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-navy hover:bg-muted"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {canManage && (
        <div className="rounded-xl border border-border bg-white shadow-sm">
          <button
            type="button"
            onClick={() => setRecurringOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
          >
            <div>
              <h3 className="text-sm font-semibold text-navy">
                Recurring schedules & templates
              </h3>
              <p className="text-xs text-muted-foreground">
                Permanent weekly patterns and quick-apply shift templates
              </p>
            </div>
            <ChevronDown
              className={cn(
                "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                recurringOpen && "rotate-180"
              )}
            />
          </button>
          {recurringOpen && (
            <div className="space-y-4 border-t border-border p-4">
              <ShiftTemplatesPanel
                initialTemplates={initialShiftTemplates}
                locations={locations}
                employees={filteredEmployees}
                weekAnchor={weekAnchor.toISOString()}
                onShiftCreated={() => void refreshShifts()}
              />
              <WorkSchedulesPanel
                initialSchedules={initialWorkSchedules}
                employees={filteredEmployees}
                onSchedulesChange={refreshShifts}
              />
            </div>
          )}
        </div>
      )}

      {panelOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            className="absolute inset-0 bg-navy/40"
            onClick={closePanel}
            aria-label="Close panel"
          />
          <div className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="text-lg font-semibold text-navy">
                {editingId ? "Edit Shift" : "Create Shift"}
              </h3>
              <button
                type="button"
                onClick={closePanel}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto">
              <div className="space-y-4 p-5">
                <div>
                  <label htmlFor="startTime" className="mb-1.5 block text-sm font-medium text-navy">
                    Start
                  </label>
                  <input
                    id="startTime"
                    type="datetime-local"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  />
                </div>

                <div>
                  <label htmlFor="endTime" className="mb-1.5 block text-sm font-medium text-navy">
                    End
                  </label>
                  <input
                    id="endTime"
                    type="datetime-local"
                    required
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  />
                </div>

                <div>
                  <label htmlFor="shiftType" className="mb-1.5 block text-sm font-medium text-navy">
                    Duty type
                  </label>
                  <select
                    id="shiftType"
                    value={form.shiftType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        shiftType: e.target.value as ShiftFormValues["shiftType"],
                      })
                    }
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  >
                    {SHIFT_DUTY_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Same duty labels as the former roster board (Parcel, Training, Off, etc.).
                  </p>
                </div>

                <div>
                  <label htmlFor="locationId" className="mb-1.5 block text-sm font-medium text-navy">
                    Geofence site
                  </label>
                  <select
                    id="locationId"
                    value={form.locationId}
                    onChange={(e) => {
                      const selected = locations.find((site) => site.id === e.target.value);
                      setForm({
                        ...form,
                        locationId: e.target.value,
                        location: selected?.name ?? form.location,
                      });
                    }}
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  >
                    <option value="">No linked site</option>
                    {locations.map((site) => (
                      <option key={site.id} value={site.id}>
                        {site.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="location" className="mb-1.5 block text-sm font-medium text-navy">
                    Location label
                  </label>
                  <input
                    id="location"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="e.g. Dallas Distribution Center"
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="assignedEmployeeId"
                    className="mb-1.5 block text-sm font-medium text-navy"
                  >
                    Assign Employee
                  </label>
                  <select
                    id="assignedEmployeeId"
                    value={form.assignedEmployeeId}
                    onChange={(e) =>
                      setForm({ ...form, assignedEmployeeId: e.target.value })
                    }
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  >
                    <option value="">Unassigned</option>
                    {employees.map((employee) => (
                      <option
                        key={employee.id}
                        value={employee.id}
                        disabled={!employee.compliant}
                      >
                        {employee.label}
                      </option>
                    ))}
                  </select>
                  {form.assignedEmployeeId &&
                    (() => {
                      const hours = hoursByEmployeeId[form.assignedEmployeeId];
                      if (!hours) return null;
                      const at40 =
                        hours.weekAssignedMinutes >= PAYDAY_WEEK_OT_THRESHOLD_MINUTES;
                      const at60 =
                        hours.last7AssignedMinutes >= ROLLING_7_DAY_MAX_MINUTES;
                      if (!at40 && !at60) return null;
                      return (
                        <div className="mt-2 space-y-1.5">
                          {at40 && (
                            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                              This employee already has{" "}
                              {formatMinutesAsHours(hours.weekAssignedMinutes)}{" "}
                              scheduled this week (≥{PAYDAY_WEEK_OT_THRESHOLD_HOURS}h).
                              Saving may require acknowledgment.
                            </p>
                          )}
                          {at60 && (
                            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                              This employee is at{" "}
                              {formatMinutesAsHours(hours.last7AssignedMinutes)}{" "}
                              in the last 7 days. Anything over{" "}
                              {ROLLING_7_DAY_MAX_HOURS}h is not allowed.
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  <p className="mt-1 text-xs text-muted-foreground">
                    Employees with expired licenses are disabled as Non-Compliant.
                  </p>
                </div>

                <div>
                  <label htmlFor="notes" className="mb-1.5 block text-sm font-medium text-navy">
                    Notes
                  </label>
                  <textarea
                    id="notes"
                    rows={3}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  />
                </div>

                {formConflicts.length > 0 && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                    <p className="font-medium">Scheduling conflict</p>
                    <ul className="mt-1 list-inside list-disc text-xs">
                      {formConflicts.map((conflict) => (
                        <li key={`${conflict.kind}-${conflict.shortLabel}`} title={conflict.message}>
                          <span className="font-medium">{conflict.shortLabel}</span>
                          {" — "}
                          {conflict.message}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-xs opacity-80">
                      Saving may fail if conflicts are not resolved.
                    </p>
                  </div>
                )}

                {error && <p className="text-sm text-destructive">{error}</p>}
              </div>

              <div className="mt-auto space-y-3 border-t border-border p-5">
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={closePanel}
                    className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-navy hover:bg-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || deleting}
                    className="flex-1 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
                  >
                    {saving ? "Saving…" : editingId ? "Save Shift" : "Create Shift"}
                  </button>
                </div>
                {editingId && canManage ? (
                  <button
                    type="button"
                    onClick={() => void deleteShift()}
                    disabled={saving || deleting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    <Trash2 className="h-4 w-4" />
                    {deleting ? "Deleting…" : "Delete shift"}
                  </button>
                ) : null}
              </div>
            </form>
          </div>
        </div>
      )}
      {ackDialog ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-navy">Scheduling acknowledgment required</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              This assignment reaches or exceeds the {PAYDAY_WEEK_OT_THRESHOLD_HOURS}-hour
              payday-week guideline. Confirm you have reviewed it before continuing.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-navy">
              {ackDialog.warnings.map((warning) => (
                <li key={warning.type} className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
                  {warning.message}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setAckDialog(null)}
                className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-navy hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void confirmSchedulingAcknowledgment()}
                className="flex-1 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
              >
                {saving ? "Saving…" : "Acknowledge & save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {blockDialog ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-red-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-red-800">
              Cannot schedule — {ROLLING_7_DAY_MAX_HOURS}-hour limit
            </h3>
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900">
              {blockDialog}
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              Anything over {ROLLING_7_DAY_MAX_HOURS} hours in a rolling 7-day window is not
              allowed. Reduce hours or choose another employee.
            </p>
            <button
              type="button"
              onClick={() => setBlockDialog(null)}
              className="mt-6 w-full rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90"
            >
              Close
            </button>
          </div>
        </div>
      ) : null}

      <SchedulePublishDialog
        open={publishDialogOpen}
        weekLabel={weekLabel}
        draftShiftCount={weekDraftCount}
        employees={employees}
        draftEmployeeIds={draftEmployeeIds}
        publishing={publishingWeek}
        onClose={() => setPublishDialogOpen(false)}
        onPublish={(employeeIds) => void publishScheduleUpdates(employeeIds)}
      />
    </div>
  );
}
