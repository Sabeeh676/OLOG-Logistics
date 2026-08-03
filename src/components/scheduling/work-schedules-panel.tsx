"use client";

import { Pencil, Plus, Repeat, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { formatFullName } from "@/lib/employees/types";
import { formatAppClockTimeRange } from "@/lib/format/date";
import {
  formatDaysOfWeek,
  formatWeeksAheadLabel,
  normalizeWeeksAhead,
  WEEKDAY_OPTIONS,
  WEEKS_AHEAD_OPTIONS,
  type WorkScheduleFormValues,
  type WorkScheduleRecord,
} from "@/lib/shifts/work-schedule-types";
import {
  DEFAULT_SHIFT_TYPE,
  WORK_SHIFT_TYPES,
  shiftTypeShortLabel,
} from "@/lib/shifts/shift-types";
import type { AssignableShiftEmployee } from "@/lib/shifts/types";
import { cn } from "@/lib/utils";

type WorkSchedulesPanelProps = {
  initialSchedules: WorkScheduleRecord[];
  employees: AssignableShiftEmployee[];
  onSchedulesChange?: () => void;
};

const EMPTY_FORM: WorkScheduleFormValues = {
  employeeId: "",
  daysOfWeek: [1, 2, 3, 4, 5],
  startTime: "08:00",
  endTime: "17:00",
  location: "",
  notes: "",
  shiftType: DEFAULT_SHIFT_TYPE,
  weeksAhead: 4,
};

function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export function WorkSchedulesPanel({
  initialSchedules,
  employees,
  onSchedulesChange,
}: WorkSchedulesPanelProps) {
  const [schedules, setSchedules] = useState(initialSchedules);
  const [panelOpen, setPanelOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<WorkScheduleFormValues>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const refreshSchedules = useCallback(async () => {
    const timeZone = browserTimeZone();
    const data = await apiClient<WorkScheduleRecord[]>(
      `/api/v1/work-schedules?timeZone=${encodeURIComponent(timeZone)}`
    );
    setSchedules(data);
    onSchedulesChange?.();
  }, [onSchedulesChange]);

  useEffect(() => {
    void refreshSchedules();
  }, [refreshSchedules]);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError("");
    setPanelOpen(true);
  }

  function openEdit(schedule: WorkScheduleRecord) {
    setEditingId(schedule.id);
    setForm({
      employeeId: schedule.employeeId,
      daysOfWeek: schedule.daysOfWeek,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      location: schedule.location ?? "",
      notes: schedule.notes ?? "",
      shiftType: schedule.shiftType ?? DEFAULT_SHIFT_TYPE,
      weeksAhead: normalizeWeeksAhead(schedule.weeksAhead),
    });
    setError("");
    setPanelOpen(true);
  }

  function closePanel() {
    setPanelOpen(false);
    setEditingId(null);
    setError("");
  }

  function toggleDay(day: number) {
    setForm((current) => ({
      ...current,
      daysOfWeek: current.daysOfWeek.includes(day)
        ? current.daysOfWeek.filter((value) => value !== day)
        : [...current.daysOfWeek, day],
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    try {
      if (form.daysOfWeek.length === 0) {
        setError("Select at least one working day.");
        return;
      }

      const payload = {
        employeeId: form.employeeId,
        daysOfWeek: form.daysOfWeek,
        startTime: form.startTime,
        endTime: form.endTime,
        timeZone:
          (editingId
            ? schedules.find((schedule) => schedule.id === editingId)?.timeZone
            : null) ?? browserTimeZone(),
        location: form.location || undefined,
        notes: form.notes || undefined,
        shiftType: form.shiftType,
        weeksAhead: normalizeWeeksAhead(form.weeksAhead),
      };

      const result = editingId
        ? await apiClient<{ message: string }>(`/api/v1/work-schedules/${editingId}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await apiClient<{ message: string }>("/api/v1/work-schedules", {
            method: "POST",
            body: JSON.stringify(payload),
          });

      setNotice(result.message);
      closePanel();
      await refreshSchedules();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save schedule.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(id: string) {
    if (!confirm("Remove this permanent schedule? Future auto-generated shifts will be cancelled.")) {
      return;
    }

    setRemovingId(id);
    setNotice("");

    try {
      const result = await apiClient<{ message: string }>(`/api/v1/work-schedules/${id}`, {
        method: "DELETE",
      });
      setNotice(result.message);
      await refreshSchedules();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove schedule.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="rounded-xl border border-border bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <Repeat className="h-4 w-4 text-orange" />
            <h3 className="text-sm font-semibold text-navy">Permanent Schedules</h3>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Set weekly time slots once — choose how far ahead to publish (1–4 weeks or forever).
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-orange px-3 py-2 text-sm font-semibold text-orange-foreground hover:bg-orange-hover"
        >
          <Plus className="h-4 w-4" />
          Add Schedule
        </button>
      </div>

      {(notice || error) && (
        <div className="border-b border-border px-5 py-3">
          {notice && (
            <p className="text-sm text-emerald-700">{notice}</p>
          )}
          {error && !panelOpen && (
            <p className="text-sm text-destructive">{error}</p>
          )}
        </div>
      )}

      <div className="p-5">
        {schedules.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No permanent schedules yet. Add one to stop creating the same shifts every day.
          </p>
        ) : (
          <ul className="space-y-3">
            {schedules.map((schedule) => (
              <li
                key={schedule.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border px-4 py-3"
              >
                <div>
                  <p className="font-medium text-navy">
                    {formatFullName(schedule.employee.firstName, schedule.employee.lastName)}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      ({schedule.employee.employeeCode})
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {formatDaysOfWeek(schedule.daysOfWeek)} ·{" "}
                    {formatAppClockTimeRange(schedule.startTime, schedule.endTime)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-sky-800">
                    {shiftTypeShortLabel(schedule.shiftType)}
                    {" · "}
                    {formatWeeksAheadLabel(schedule.weeksAhead)}
                  </p>
                  {schedule.location && (
                    <p className="mt-1 text-xs text-muted-foreground">{schedule.location}</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(schedule)}
                    className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-navy hover:bg-muted"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={removingId === schedule.id}
                    onClick={() => void handleRemove(schedule.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-destructive/30 px-2.5 py-1 text-xs font-medium text-destructive hover:bg-destructive/5 disabled:opacity-60"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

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
                {editingId ? "Edit Permanent Schedule" : "Add Permanent Schedule"}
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
                  <label htmlFor="ws-employee" className="mb-1.5 block text-sm font-medium text-navy">
                    Employee
                  </label>
                  <select
                    id="ws-employee"
                    required
                    value={form.employeeId}
                    onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  >
                    <option value="">Select employee</option>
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
                </div>

                <div>
                  <p className="mb-2 text-sm font-medium text-navy">Working days</p>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAY_OPTIONS.map((day) => (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleDay(day.value)}
                        className={cn(
                          "rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                          form.daysOfWeek.includes(day.value)
                            ? "border-orange bg-orange/10 text-orange"
                            : "border-border text-muted-foreground hover:bg-canvas"
                        )}
                      >
                        {day.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ws-start" className="mb-1.5 block text-sm font-medium text-navy">
                      Start time
                    </label>
                    <input
                      id="ws-start"
                      type="time"
                      required
                      value={form.startTime}
                      onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                      className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="ws-end" className="mb-1.5 block text-sm font-medium text-navy">
                      End time
                    </label>
                    <input
                      id="ws-end"
                      type="time"
                      required
                      value={form.endTime}
                      onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                      className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="ws-shift-type" className="mb-1.5 block text-sm font-medium text-navy">
                    Shift type
                  </label>
                  <select
                    id="ws-shift-type"
                    required
                    value={form.shiftType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        shiftType: e.target.value as WorkScheduleFormValues["shiftType"],
                      })
                    }
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  >
                    {WORK_SHIFT_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Applied to auto-generated shifts, the roster board, and the weekly schedule.
                  </p>
                </div>

                <div>
                  <label htmlFor="ws-publish-for" className="mb-1.5 block text-sm font-medium text-navy">
                    Publish for
                  </label>
                  <select
                    id="ws-publish-for"
                    required
                    value={form.weeksAhead}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        weeksAhead: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  >
                    {WEEKS_AHEAD_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-muted-foreground">
                    How far ahead shifts are auto-created from this permanent schedule.
                    Forever generates up to 1 year.
                  </p>
                </div>

                <div>
                  <label htmlFor="ws-location" className="mb-1.5 block text-sm font-medium text-navy">
                    Location
                  </label>
                  <input
                    id="ws-location"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="e.g. Dallas Distribution Center"
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  />
                </div>

                <div>
                  <label htmlFor="ws-notes" className="mb-1.5 block text-sm font-medium text-navy">
                    Notes
                  </label>
                  <textarea
                    id="ws-notes"
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  />
                </div>

                <p className="text-xs text-muted-foreground">
                  Shifts will be auto-created for the next{" "}
                  {formatWeeksAheadLabel(form.weeksAhead).toLowerCase()} on the selected days.
                  Use one-off shifts for exceptions.
                </p>

                {error && <p className="text-sm text-destructive">{error}</p>}
              </div>

              <div className="mt-auto flex gap-3 border-t border-border p-5">
                <button
                  type="button"
                  onClick={closePanel}
                  className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-navy hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
                >
                  {saving ? "Saving…" : editingId ? "Save Schedule" : "Create Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
