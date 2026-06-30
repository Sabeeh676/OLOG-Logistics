"use client";

import { CalendarRange, Plus, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { AvailabilityRecord } from "@/lib/availability/types";
import { WEEKDAY_OPTIONS } from "@/lib/shifts/work-schedule-types";
import { cn } from "@/lib/utils";

type AvailabilityModuleProps = {
  initialRecords: AvailabilityRecord[];
  canManageTeam: boolean;
  employees: { id: string; label: string }[];
  selfEmployeeId: string | null;
  employeeName: string;
};

const EMPTY_FORM = {
  employeeId: "",
  isRecurring: true,
  daysOfWeek: [] as number[],
  specificDate: "",
  endDate: "",
  startTime: "09:00",
  endTime: "17:00",
  notes: "",
};

export function AvailabilityModule({
  initialRecords,
  canManageTeam,
  employees,
  selfEmployeeId,
  employeeName,
}: AvailabilityModuleProps) {
  const [records, setRecords] = useState(initialRecords);
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    employeeId: selfEmployeeId ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const listEndpoint = canManageTeam ? "/api/v1/availability" : "/api/v1/availability/me";
  const createEndpoint = canManageTeam ? "/api/v1/availability" : "/api/v1/availability/me";

  const refresh = useCallback(async () => {
    const data = await apiClient<AvailabilityRecord[]>(listEndpoint);
    setRecords(data);
  }, [listEndpoint]);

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
    setMessage("");

    try {
      const payload = {
        ...(canManageTeam ? { employeeId: form.employeeId } : {}),
        kind: "UNAVAILABLE" as const,
        isRecurring: form.isRecurring,
        daysOfWeek: form.isRecurring ? form.daysOfWeek : undefined,
        specificDate: !form.isRecurring ? form.specificDate : undefined,
        endDate: !form.isRecurring && form.endDate ? form.endDate : undefined,
        startTime: form.startTime,
        endTime: form.endTime,
        notes: form.notes || undefined,
      };

      await apiClient(createEndpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setMessage("Availability saved. Schedulers will see conflicts like Deputy.");
      setForm({ ...EMPTY_FORM, employeeId: selfEmployeeId ?? form.employeeId });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save availability.");
    } finally {
      setSaving(false);
    }
  }

  async function removeRecord(id: string) {
    if (!window.confirm("Remove this availability block?")) return;

    try {
      if (canManageTeam) {
        await apiClient(`/api/v1/availability/${id}`, { method: "DELETE" });
      } else {
        await apiClient(`/api/v1/availability/me?id=${id}`, { method: "DELETE" });
      }
      await refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to remove availability.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">Availability</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {canManageTeam
            ? "Mark when employees cannot work — scheduling blocks conflicts (Deputy-style)."
            : `${employeeName}, tell managers when you cannot work.`}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-border bg-white p-6 shadow-sm"
      >
        <div className="mb-4 flex items-center gap-2">
          <CalendarRange className="h-5 w-5 text-orange" />
          <h2 className="text-lg font-semibold text-navy">Add unavailability</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Times you cannot work. This is separate from the permanent work schedule on
            Scheduling — conflicting unavailability is cleared when a work schedule is saved.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {canManageTeam && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-navy">Employee</label>
              <select
                required
                value={form.employeeId}
                onChange={(e) => setForm((c) => ({ ...c, employeeId: e.target.value }))}
                className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              >
                <option value="">Select employee</option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-navy">Pattern</label>
            <select
              value={form.isRecurring ? "recurring" : "once"}
              onChange={(e) =>
                setForm((c) => ({ ...c, isRecurring: e.target.value === "recurring" }))
              }
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            >
              <option value="recurring">Repeats weekly</option>
              <option value="once">One-off date</option>
            </select>
          </div>

          {form.isRecurring ? (
            <div className="md:col-span-2">
              <p className="mb-2 text-sm font-medium text-navy">Days</p>
              <div className="flex flex-wrap gap-2">
                {WEEKDAY_OPTIONS.map((day) => (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-sm font-medium",
                      form.daysOfWeek.includes(day.value)
                        ? "border-orange bg-orange text-orange-foreground"
                        : "border-border text-muted-foreground"
                    )}
                  >
                    {day.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-navy">Date</label>
                <input
                  type="date"
                  required
                  value={form.specificDate}
                  onChange={(e) => setForm((c) => ({ ...c, specificDate: e.target.value }))}
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-navy">
                  End date (optional)
                </label>
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(e) => setForm((c) => ({ ...c, endDate: e.target.value }))}
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-navy">From</label>
            <input
              type="time"
              required
              value={form.startTime}
              onChange={(e) => setForm((c) => ({ ...c, startTime: e.target.value }))}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-navy">To</label>
            <input
              type="time"
              required
              value={form.endTime}
              onChange={(e) => setForm((c) => ({ ...c, endTime: e.target.value }))}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-navy">Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm((c) => ({ ...c, notes: e.target.value }))}
              placeholder="e.g. School pickup, second job"
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        {message && (
          <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          {saving ? "Saving…" : "Save availability"}
        </button>
      </form>

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-semibold text-navy">Current blocks</h2>
        </div>
        {records.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No availability rules yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {records.map((record) => (
              <li
                key={record.id}
                className="flex items-center justify-between gap-4 px-4 py-3"
              >
                <div>
                  <p className="font-medium text-navy">
                    {record.employeeName ?? employeeName} · {record.summary}
                  </p>
                  {record.notes && (
                    <p className="text-sm text-muted-foreground">{record.notes}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void removeRecord(record.id)}
                  className="rounded-lg p-2 text-muted-foreground hover:bg-canvas hover:text-destructive"
                  aria-label="Remove"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
