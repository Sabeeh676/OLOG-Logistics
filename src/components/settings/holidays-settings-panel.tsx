"use client";

import { CalendarDays, Plus, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { CompanyHolidayRecord } from "@/lib/holidays/types";
import { cn } from "@/lib/utils";

type HolidaysSettingsPanelProps = {
  initialHolidays: CompanyHolidayRecord[];
};

const EMPTY_FORM = {
  name: "",
  date: "",
};

export function HolidaysSettingsPanel({ initialHolidays }: HolidaysSettingsPanelProps) {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [holidays, setHolidays] = useState(initialHolidays);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const yearOptions = useMemo(
    () => [currentYear - 1, currentYear, currentYear + 1],
    [currentYear]
  );

  const refreshHolidays = useCallback(async (targetYear: number) => {
    const data = await apiClient<CompanyHolidayRecord[]>(
      `/api/v1/company-holidays?year=${targetYear}&includeInactive=true`
    );
    setHolidays(data);
  }, []);

  async function handleYearChange(nextYear: number) {
    setYear(nextYear);
    setError("");
    setMessage("");
    try {
      await refreshHolidays(nextYear);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load holidays.");
    }
  }

  async function addHoliday(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      if (!form.name.trim() || !form.date) {
        setError("Holiday name and date are required.");
        return;
      }

      await apiClient<CompanyHolidayRecord>("/api/v1/company-holidays", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          date: form.date,
        }),
      });

      setForm(EMPTY_FORM);
      setMessage("Holiday added. Draft timesheets for that week were recalculated.");
      await refreshHolidays(year);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add holiday.");
    } finally {
      setSaving(false);
    }
  }

  async function removeHoliday(id: string, name: string) {
    if (!window.confirm(`Remove "${name}" from the company holiday calendar?`)) {
      return;
    }

    setError("");
    setMessage("");

    try {
      await apiClient(`/api/v1/company-holidays/${id}`, { method: "DELETE" });
      setMessage("Holiday removed. Draft timesheets for that week were recalculated.");
      await refreshHolidays(year);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove holiday.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="max-w-3xl rounded-2xl border border-border bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-start gap-3">
          <div className="rounded-lg bg-orange/10 p-2 text-orange">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-navy">Company holidays</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Hours worked on a listed holiday are paid as holiday time at your holiday
              pay multiplier (set under Company Policies). Approved timesheets include
              holiday hours in payroll export.
            </p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <label className="text-sm font-medium text-navy" htmlFor="holiday-year">
            Calendar year
          </label>
          <select
            id="holiday-year"
            value={year}
            onChange={(event) => void handleYearChange(Number(event.target.value))}
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm"
          >
            {yearOptions.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={addHoliday} className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <input
            type="text"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            placeholder="Holiday name (e.g. Independence Day)"
            className="rounded-lg border border-border px-3 py-2 text-sm"
          />
          <input
            type="date"
            value={form.date}
            onChange={(event) => setForm({ ...form, date: event.target.value })}
            className="rounded-lg border border-border px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-white hover:bg-orange/90 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {saving ? "Adding…" : "Add holiday"}
          </button>
        </form>

        {error ? (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        ) : null}
        {message ? (
          <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {message}
          </p>
        ) : null}
      </div>

      <div className="max-w-3xl overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3 font-medium">Date</th>
              <th className="px-5 py-3 font-medium">Holiday</th>
              <th className="px-5 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {holidays.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-5 py-8 text-center text-muted-foreground">
                  No holidays configured for {year}.
                </td>
              </tr>
            ) : (
              holidays.map((holiday) => (
                <tr
                  key={holiday.id}
                  className={cn(!holiday.isActive && "opacity-60")}
                >
                  <td className="px-5 py-3 font-medium text-navy">{holiday.date}</td>
                  <td className="px-5 py-3">{holiday.name}</td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void removeHoliday(holiday.id, holiday.name)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
