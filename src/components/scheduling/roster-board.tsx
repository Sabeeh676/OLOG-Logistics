"use client";

import { ChevronLeft, ChevronRight, Copy, Send } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient, ApiClientError } from "@/lib/api/client";
import { formatAppMonthDay, formatAppWeekday } from "@/lib/format/date";
import {
  formatRosterCellLabel,
  ROSTER_BLOCK_BY_TYPE,
  ROSTER_BLOCK_TYPES,
  ROSTER_SUMMARY_ROWS,
  toRosterWeekStartKey,
  type RosterAssignmentRecord,
  type RosterBlockType,
  type RosterWeekRecord,
} from "@/lib/roster/types";
import { getWeekDays, getWeekStart } from "@/lib/shifts/types";
import type { AssignableShiftEmployee } from "@/lib/shifts/types";
import { cn } from "@/lib/utils";

type RosterBoardProps = {
  employees: AssignableShiftEmployee[];
  canManage: boolean;
  initialWeekAnchor: string;
};

function assignmentKey(employeeId: string, dayOfWeek: number): string {
  return `${employeeId}:${dayOfWeek}`;
}

export function RosterBoard({
  employees,
  canManage,
  initialWeekAnchor,
}: RosterBoardProps) {
  const [weekAnchor, setWeekAnchor] = useState(() => new Date(initialWeekAnchor));
  const [week, setWeek] = useState<RosterWeekRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [copyingWeek, setCopyingWeek] = useState(false);
  const [error, setError] = useState("");

  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);
  const weekStart = useMemo(() => getWeekStart(weekAnchor), [weekAnchor]);
  const weekStartKey = useMemo(() => toRosterWeekStartKey(weekStart), [weekStart]);

  const assignmentMap = useMemo(() => {
    const map = new Map<string, RosterAssignmentRecord>();
    for (const assignment of week?.assignments ?? []) {
      map.set(assignmentKey(assignment.employeeId, assignment.dayOfWeek), assignment);
    }
    return map;
  }, [week]);

  const loadWeek = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiClient<RosterWeekRecord>(
        `/api/v1/roster/week?weekStart=${encodeURIComponent(weekStartKey)}`
      );
      setWeek(data);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        setWeek(null);
        setError("This week's roster has not been published yet.");
      } else {
        setError(err instanceof Error ? err.message : "Failed to load roster.");
      }
    } finally {
      setLoading(false);
    }
  }, [weekStartKey]);

  useEffect(() => {
    void loadWeek();
  }, [loadWeek]);

  const updateCell = async (
    employeeId: string,
    dayOfWeek: number,
    blockType: RosterBlockType | "",
    note: string
  ) => {
    if (!canManage) return;

    const key = assignmentKey(employeeId, dayOfWeek);
    setSavingKey(key);
    setError("");

    try {
      const data = await apiClient<RosterWeekRecord>("/api/v1/roster/assignments", {
        method: "PATCH",
        body: JSON.stringify({
          weekStart: weekStartKey,
          employeeId,
          dayOfWeek,
          blockType: blockType || null,
          note: note.trim() || null,
        }),
      });
      setWeek(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save cell.");
    } finally {
      setSavingKey(null);
    }
  };

  const publishWeek = async () => {
    if (!canManage) return;
    setPublishing(true);
    setError("");
    try {
      const data = await apiClient<{ week: RosterWeekRecord; notifiedEmployees: number }>(
        "/api/v1/roster/week/publish",
        {
          method: "POST",
          body: JSON.stringify({
            weekStart: weekStartKey,
          }),
        }
      );
      setWeek(data.week);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to publish roster.");
    } finally {
      setPublishing(false);
    }
  };

  const copyPreviousWeek = async () => {
    if (!canManage) return;
    if (
      !confirm(
        "Copy all roster assignments from the previous week into this week? This replaces the current week's roster."
      )
    ) {
      return;
    }

    setCopyingWeek(true);
    setError("");
    try {
      const sourceWeekStart = new Date(weekStart);
      sourceWeekStart.setDate(sourceWeekStart.getDate() - 7);

      const result = await apiClient<{
        copied: number;
        skipped: number;
        week: RosterWeekRecord;
      }>("/api/v1/roster/week/copy", {
        method: "POST",
        body: JSON.stringify({
          sourceWeekStart: sourceWeekStart.toISOString(),
          targetWeekStart: weekStart.toISOString(),
        }),
      });

      setWeek(result.week);
      const skippedNote =
        result.skipped > 0 ? ` ${result.skipped} skipped (inactive employees).` : "";
      alert(`Copied ${result.copied} assignment${result.copied === 1 ? "" : "s"}.${skippedNote}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to copy previous week.");
    } finally {
      setCopyingWeek(false);
    }
  };

  const weekLabel = `${formatAppMonthDay(weekDays[0]!)} – ${formatAppMonthDay(weekDays[6]!)}`;

  return (
    <div className="rounded-xl border border-border bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-navy">Roster Board</h3>
          {week?.isDraft && canManage && (
            <p className="text-xs text-amber-700">
              Draft — not visible to employees until published.
            </p>
          )}
          {week?.status === "PUBLISHED" && (
            <p className="text-xs text-emerald-700">Published roster</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <button
              type="button"
              onClick={() => void copyPreviousWeek()}
              disabled={copyingWeek || loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-navy hover:bg-muted disabled:opacity-60"
            >
              <Copy className="h-3.5 w-3.5" />
              {copyingWeek ? "Copying…" : "Copy prev week"}
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={() => void publishWeek()}
              disabled={publishing || loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-2 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {publishing ? "Publishing…" : "Publish roster"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const prev = new Date(weekAnchor);
              prev.setDate(prev.getDate() - 7);
              setWeekAnchor(prev);
            }}
            className="rounded-lg border border-border p-2 text-muted-foreground hover:bg-muted"
            aria-label="Previous week"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[10rem] text-center text-sm font-medium text-navy">
            {weekLabel}
          </span>
          <button
            type="button"
            onClick={() => {
              const next = new Date(weekAnchor);
              next.setDate(next.getDate() + 7);
              setWeekAnchor(next);
            }}
            className="rounded-lg border border-border p-2 text-muted-foreground hover:bg-muted"
            aria-label="Next week"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setWeekAnchor(new Date())}
            className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-navy hover:bg-muted"
          >
            Today
          </button>
        </div>
      </div>

      {error && (
        <p className="border-b border-border bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="sticky left-0 z-10 min-w-[10rem] border-r border-border bg-muted/40 px-3 py-2 text-left font-semibold text-navy">
                Employee
              </th>
              {weekDays.map((day, index) => (
                <th
                  key={index}
                  className="min-w-[8.5rem] px-2 py-2 text-center font-semibold text-navy"
                >
                  <div>{formatAppWeekday(day)}</div>
                  <div className="text-xs font-normal text-muted-foreground">
                    {formatAppMonthDay(day)}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                  Loading roster…
                </td>
              </tr>
            ) : employees.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                  No schedulable employees.
                </td>
              </tr>
            ) : (
              employees.map((employee) => (
                <tr key={employee.id} className="border-b border-border">
                  <td className="sticky left-0 z-10 border-r border-border bg-white px-3 py-2 font-medium text-navy">
                    <div>{employee.label}</div>
                    <div className="text-xs text-muted-foreground">{employee.employeeCode}</div>
                  </td>
                  {weekDays.map((_, dayIndex) => {
                    const assignment = assignmentMap.get(assignmentKey(employee.id, dayIndex));
                    const cellKey = assignmentKey(employee.id, dayIndex);
                    const isSaving = savingKey === cellKey;
                    const blockType = assignment?.blockType ?? "";
                    const note = assignment?.note ?? "";
                    const blockConfig = blockType
                      ? ROSTER_BLOCK_BY_TYPE[blockType as RosterBlockType]
                      : null;

                    return (
                      <td key={dayIndex} className="p-1 align-top">
                        {canManage ? (
                          <RosterEditableCell
                            blockType={blockType}
                            note={note}
                            disabled={isSaving || loading}
                            onChange={(nextType, nextNote) =>
                              void updateCell(employee.id, dayIndex, nextType, nextNote)
                            }
                          />
                        ) : (
                          <div
                            className={cn(
                              "min-h-[3.25rem] rounded-md px-2 py-1.5 text-xs",
                              blockConfig
                                ? `${blockConfig.bgClass} ${blockConfig.textClass}`
                                : "bg-muted/30 text-muted-foreground"
                            )}
                          >
                            {blockConfig ? (
                              <>
                                <div className="font-semibold">
                                  {formatRosterCellLabel(blockType as RosterBlockType, note)}
                                </div>
                                {blockType === "TRAINING" && note && (
                                  <div className="truncate">{note}</div>
                                )}
                              </>
                            ) : (
                              <span className="text-muted-foreground/60">—</span>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}

            {week &&
              ROSTER_SUMMARY_ROWS.map((row) => (
                <tr key={row.key} className="border-t border-border bg-slate-100">
                  <td className="sticky left-0 z-10 border-r border-border bg-slate-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    {row.label}
                  </td>
                  {week.summary[row.key].map((count, dayIndex) => (
                    <td
                      key={dayIndex}
                      className="px-2 py-2 text-center text-sm font-semibold text-slate-700"
                    >
                      {count}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type RosterEditableCellProps = {
  blockType: RosterBlockType | "";
  note: string;
  disabled: boolean;
  onChange: (blockType: RosterBlockType | "", note: string) => void;
};

function RosterEditableCell({
  blockType,
  note,
  disabled,
  onChange,
}: RosterEditableCellProps) {
  const [localNote, setLocalNote] = useState(note);
  const blockConfig = blockType ? ROSTER_BLOCK_BY_TYPE[blockType] : null;

  useEffect(() => {
    setLocalNote(note);
  }, [note]);

  return (
    <div
      className={cn(
        "flex min-h-[3.25rem] flex-col gap-1 rounded-md p-1",
        blockConfig ? `${blockConfig.bgClass} ${blockConfig.textClass}` : "bg-muted/20"
      )}
    >
      <select
        value={blockType}
        disabled={disabled}
        onChange={(event) => {
          const next = event.target.value as RosterBlockType | "";
          onChange(next, localNote);
        }}
        className={cn(
          "w-full rounded border border-border/60 bg-white/80 px-1 py-0.5 text-xs font-medium",
          blockConfig?.textClass
        )}
      >
        <option value="">—</option>
        {ROSTER_BLOCK_TYPES.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {blockType === "TRAINING" && (
        <input
          type="text"
          value={localNote}
          disabled={disabled}
          placeholder="Trainee name"
          onChange={(event) => setLocalNote(event.target.value)}
          onBlur={() => {
            if (localNote !== note) {
              onChange(blockType, localNote);
            }
          }}
          className="w-full rounded border border-border/60 bg-white/80 px-1 py-0.5 text-xs"
        />
      )}
      {blockType && blockType !== "TRAINING" && (
        <input
          type="text"
          value={localNote}
          disabled={disabled}
          placeholder="Note (optional)"
          onChange={(event) => setLocalNote(event.target.value)}
          onBlur={() => {
            if (localNote !== note) {
              onChange(blockType, localNote);
            }
          }}
          className="w-full rounded border border-border/60 bg-white/80 px-1 py-0.5 text-xs"
        />
      )}
    </div>
  );
}
