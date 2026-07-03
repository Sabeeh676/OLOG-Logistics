"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import type { AssignableShiftEmployee } from "@/lib/shifts/types";
import { cn } from "@/lib/utils";

type SchedulePublishDialogProps = {
  open: boolean;
  weekLabel: string;
  draftShiftCount: number;
  employees: AssignableShiftEmployee[];
  draftEmployeeIds: string[];
  publishing: boolean;
  onClose: () => void;
  onPublish: (employeeIds: string[] | null) => void;
};

export function SchedulePublishDialog({
  open,
  weekLabel,
  draftShiftCount,
  employees,
  draftEmployeeIds,
  publishing,
  onClose,
  onPublish,
}: SchedulePublishDialogProps) {
  const [mode, setMode] = useState<"everyone" | "selected">("everyone");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const employeesWithDrafts = useMemo(
    () => employees.filter((employee) => draftEmployeeIds.includes(employee.id)),
    [draftEmployeeIds, employees]
  );

  useEffect(() => {
    if (!open) return;
    setMode("everyone");
    setSelectedIds(draftEmployeeIds);
  }, [draftEmployeeIds, open]);

  if (!open) return null;

  function toggleEmployee(id: string) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((row) => row !== id) : [...current, id]
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 p-4">
      <div
        className="w-full max-w-lg rounded-xl border border-border bg-white shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-schedule-title"
      >
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h3 id="publish-schedule-title" className="text-lg font-semibold text-navy">
              Push schedule updates
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {weekLabel} · {draftShiftCount} draft shift{draftShiftCount === 1 ? "" : "s"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="inline-flex rounded-lg border border-border p-0.5">
            <button
              type="button"
              onClick={() => setMode("everyone")}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium",
                mode === "everyone" ? "bg-navy text-white" : "text-muted-foreground hover:bg-muted"
              )}
            >
              Everyone
            </button>
            <button
              type="button"
              onClick={() => setMode("selected")}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium",
                mode === "selected" ? "bg-navy text-white" : "text-muted-foreground hover:bg-muted"
              )}
            >
              Selected employees
            </button>
          </div>

          {mode === "everyone" ? (
            <p className="text-sm text-navy/80">
              Publish all draft shifts this week and notify every assigned employee who receives
              new schedule visibility.
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-navy/80">
                Publish draft shifts only for selected employees and notify them.
              </p>
              {employeesWithDrafts.length === 0 ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  No assigned employees have draft shifts this week.
                </p>
              ) : (
                <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                  {employeesWithDrafts.map((employee) => (
                    <label
                      key={employee.id}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50"
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(employee.id)}
                        onChange={() => toggleEmployee(employee.id)}
                        className="rounded border-border"
                      />
                      <span className="text-sm text-navy">{employee.label}</span>
                      <span className="text-xs text-muted-foreground">{employee.employeeCode}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={publishing}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-navy hover:bg-muted disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={
              publishing ||
              draftShiftCount === 0 ||
              (mode === "selected" &&
                (employeesWithDrafts.length === 0 || selectedIds.length === 0))
            }
            onClick={() =>
              onPublish(mode === "everyone" ? null : selectedIds)
            }
            className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
          >
            {publishing ? "Publishing…" : "Publish & notify"}
          </button>
        </div>
      </div>
    </div>
  );
}
