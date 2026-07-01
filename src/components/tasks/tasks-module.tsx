"use client";

import { CheckSquare, Plus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { formatFullName } from "@/lib/employees/types";
import type { UserRole } from "@/lib/auth/types";
import { TaskCompleteDialog } from "@/components/tasks/task-complete-dialog";
import type { ShiftOption } from "@/lib/tasks/types";
import {
  RECURRENCE_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_STYLES,
  TASK_STATUS_LABELS,
  TASK_STATUS_STYLES,
  type TaskRecord,
} from "@/lib/tasks/types";
import {
  EMPLOYEE_WORK_STATUS_LABELS,
  isWorkItemOpen,
  WORK_ITEM_KIND_LABELS,
  WORK_ITEM_STATUS_STYLES,
  type WorkItemRecord,
} from "@/lib/work-items/types";
import { cn } from "@/lib/utils";

type EmployeeOption = {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
};

type TasksModuleProps = {
  role: UserRole;
  initialMyWorkItems: WorkItemRecord[];
  initialTeamWorkItems?: WorkItemRecord[];
  initialTeamTasks?: TaskRecord[];
  employees?: EmployeeOption[];
  shiftOptions?: ShiftOption[];
  viewerName: string;
  focusKey?: string | null;
};

type TaskPriority = TaskRecord["priority"];
type RecurrenceType = TaskRecord["recurrenceType"];

const PRIORITY_OPTIONS: TaskPriority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const RECURRENCE_OPTIONS: RecurrenceType[] = [
  "NONE",
  "DAILY",
  "WEEKLY",
  "MONTHLY",
];

export function TasksModule({
  role,
  initialMyWorkItems,
  initialTeamWorkItems = [],
  initialTeamTasks = [],
  employees = [],
  shiftOptions = [],
  viewerName,
  focusKey = null,
}: TasksModuleProps) {
  const isManager = role === "COMPANY_ADMIN" || role === "SUPERVISOR";
  const [tab, setTab] = useState<"mine" | "team">(isManager ? "team" : "mine");
  const [myWorkItems, setMyWorkItems] = useState(initialMyWorkItems);
  const [teamWorkItems, setTeamWorkItems] = useState(initialTeamWorkItems);
  const [teamTasks, setTeamTasks] = useState(initialTeamTasks);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [completeTask, setCompleteTask] = useState<TaskRecord | null>(null);

  useEffect(() => {
    if (!focusKey) return;
    const element = document.getElementById(focusKey);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [focusKey, myWorkItems.length]);

  const [assigneeId, setAssigneeId] = useState(employees[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [dueDate, setDueDate] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [recurrenceType, setRecurrenceType] =
    useState<RecurrenceType>("NONE");
  const [recurrenceEndDate, setRecurrenceEndDate] = useState("");

  const assigneeShifts = useMemo(
    () => shiftOptions.filter((shift) => shift.employeeId === assigneeId),
    [assigneeId, shiftOptions]
  );

  const visibleItems = tab === "mine" ? myWorkItems : teamWorkItems;

  const filteredItems = useMemo(() => {
    if (statusFilter === "all") return visibleItems;
    if (statusFilter === "open") {
      return visibleItems.filter((item) => isWorkItemOpen(item));
    }
    return visibleItems.filter((item) => item.status === statusFilter);
  }, [statusFilter, visibleItems]);

  const openCount = useMemo(
    () => myWorkItems.filter((item) => isWorkItemOpen(item)).length,
    [myWorkItems]
  );

  const loadTasks = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      const myData = await apiClient<{ items: WorkItemRecord[] }>(
        "/api/v1/work-items/me"
      );
      setMyWorkItems(myData.items);

      if (isManager) {
        const teamData = await apiClient<{ items: WorkItemRecord[] }>(
          "/api/v1/work-items/team"
        );
        setTeamWorkItems(teamData.items);
        const tasksData = await apiClient<{ tasks: TaskRecord[] }>("/api/v1/tasks");
        setTeamTasks(tasksData.tasks);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tasks.");
    } finally {
      setRefreshing(false);
    }
  }, [isManager]);

  const assignTask = async () => {
    if (!assigneeId || !title.trim()) {
      setError("Assignee and title are required.");
      return;
    }
    if (recurrenceType !== "NONE" && !dueDate) {
      setError("Due date is required for recurring tasks.");
      return;
    }

    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const data = await apiClient<{ task: TaskRecord; message: string }>(
        "/api/v1/tasks",
        {
          method: "POST",
          body: JSON.stringify({
            assigneeId,
            title: title.trim(),
            description: description.trim() || undefined,
            priority,
            dueDate: dueDate || undefined,
            shiftId: shiftId || undefined,
            recurrenceType,
            recurrenceEndDate:
              recurrenceType !== "NONE" && recurrenceEndDate
                ? recurrenceEndDate
                : undefined,
          }),
        }
      );
      setMessage(data.message);
      setShowForm(false);
      setTitle("");
      setDescription("");
      setDueDate("");
      setShiftId("");
      setRecurrenceType("NONE");
      setRecurrenceEndDate("");
      setPriority("MEDIUM");
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to assign task.");
    } finally {
      setSubmitting(false);
    }
  };

  const updateOwnStatus = async (taskId: string) => {
    setError("");
    setMessage("");
    try {
      const data = await apiClient<{ task: TaskRecord; message: string }>(
        `/api/v1/tasks/${taskId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: "IN_PROGRESS" }),
        }
      );
      setMyWorkItems((items) =>
        items.map((item) =>
          item.kind === "TASK" && item.id === taskId && item.task
            ? { ...item, task: data.task, status: "IN_PROGRESS" }
            : item
        )
      );
      setMessage(data.message);
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update task.");
    }
  };

  const updateWorkItemStatus = async (
    item: WorkItemRecord,
    status: "ACKNOWLEDGED" | "IN_PROGRESS" | "COMPLETED" | "UNABLE"
  ) => {
    setError("");
    setMessage("");
    try {
      const data = await apiClient<{ item: WorkItemRecord; message: string }>(
        "/api/v1/work-items/me",
        {
          method: "PATCH",
          body: JSON.stringify({
            kind: item.kind,
            id: item.id,
            status,
          }),
        }
      );
      setMyWorkItems((items) =>
        items.map((row) => (row.focusKey === item.focusKey ? data.item : row))
      );
      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status.");
    }
  };

  const handleTaskCompleted = (task: TaskRecord) => {
    setMyWorkItems((items) =>
      items.map((item) =>
        item.kind === "TASK" && item.id === task.id && item.task
          ? { ...item, task, status: "COMPLETED" }
          : item
      )
    );
    setMessage("Task completed with submission.");
    void loadTasks();
  };

  const cancelTask = async (taskId: string) => {
    setError("");
    setMessage("");
    try {
      const data = await apiClient<{ task: TaskRecord; message: string }>(
        `/api/v1/tasks/${taskId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: "CANCELLED" }),
        }
      );
      const merge = (list: TaskRecord[]) =>
        list.map((task) => (task.id === taskId ? data.task : task));
      setTeamTasks(merge);
      setMessage("Task cancelled.");
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to cancel task.");
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CheckSquare className="h-6 w-6 text-orange" />
            <h2 className="text-2xl font-bold tracking-tight text-navy">Tasks</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {isManager
              ? "Assign work to your team and track shifts, dispatches, and task completion."
              : `Shifts, dispatches, and tasks assigned to ${viewerName}. Update status as you go.`}
          </p>
          {openCount > 0 ? (
            <p className="mt-2 text-sm font-medium text-navy">
              {openCount} open item{openCount === 1 ? "" : "s"} on your list
            </p>
          ) : null}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadTasks()}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-navy hover:bg-muted/50 disabled:opacity-60"
          >
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            Refresh
          </button>
          {isManager ? (
            <button
              type="button"
              onClick={() => {
                setShowForm((value) => !value);
                setError("");
                setMessage("");
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-orange px-3 py-2 text-sm font-semibold text-white hover:bg-orange/90"
            >
              <Plus className="h-4 w-4" />
              Assign task
            </button>
          ) : null}
        </div>
      </div>

      {message ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {isManager ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("team")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium",
              tab === "team"
                ? "bg-navy text-white"
                : "border border-border bg-white text-navy"
            )}
          >
            Team tasks
          </button>
          <button
            type="button"
            onClick={() => setTab("mine")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium",
              tab === "mine"
                ? "bg-navy text-white"
                : "border border-border bg-white text-navy"
            )}
          >
            My tasks
          </button>
        </div>
      ) : null}

      {showForm && isManager ? (
        <div className="rounded-xl border border-border bg-white p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-navy">Assign new task</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-navy">Assign to</span>
              <select
                value={assigneeId}
                onChange={(event) => setAssigneeId(event.target.value)}
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
              >
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {formatFullName(employee.firstName, employee.lastName)} (
                    {employee.employeeCode})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-navy">Title</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Restock depot supplies"
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-navy">Priority</span>
              <select
                value={priority}
                onChange={(event) =>
                  setPriority(event.target.value as TaskPriority)
                }
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
              >
                {PRIORITY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {TASK_PRIORITY_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-navy">
                Due date {recurrenceType !== "NONE" ? "" : "(optional)"}
              </span>
              <input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-navy">Recurrence</span>
              <select
                value={recurrenceType}
                onChange={(event) =>
                  setRecurrenceType(event.target.value as RecurrenceType)
                }
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
              >
                {RECURRENCE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {RECURRENCE_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>
            {recurrenceType !== "NONE" ? (
              <label className="block text-sm">
                <span className="font-medium text-navy">Repeat until (optional)</span>
                <input
                  type="date"
                  value={recurrenceEndDate}
                  onChange={(event) => setRecurrenceEndDate(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
                />
              </label>
            ) : null}
            {assigneeShifts.length > 0 ? (
              <label className="block text-sm sm:col-span-2">
                <span className="font-medium text-navy">Link to shift (optional)</span>
                <select
                  value={shiftId}
                  onChange={(event) => setShiftId(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
                >
                  <option value="">No linked shift</option>
                  {assigneeShifts.map((shift) => (
                    <option key={shift.id} value={shift.id}>
                      {shift.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-navy">Description (optional)</span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => void assignTask()}
              disabled={submitting}
              className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
            >
              {submitting ? "Assigning…" : "Assign task"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-navy hover:bg-muted/50"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-navy">Filter:</span>
        {[
          { value: "open", label: "Open" },
          { value: "PENDING", label: "Pending" },
          { value: "IN_PROGRESS", label: "In progress" },
          { value: "COMPLETED", label: "Completed" },
          { value: "all", label: "All" },
        ].map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setStatusFilter(option.value)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-semibold",
              statusFilter === option.value
                ? "bg-orange text-white"
                : "border border-border bg-white text-navy"
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="border-b border-border px-4 py-3">
          <h3 className="font-semibold text-navy">
            {tab === "team" ? "Team tasks" : "My tasks"}
          </h3>
        </div>
        {filteredItems.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No items match this filter. Assigned shifts and dispatches appear here automatically.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {filteredItems.map((item) => {
              const task = item.task;
              const isFocused = focusKey === item.focusKey;
              const statusLabel =
                item.kind === "TASK" && task
                  ? TASK_STATUS_LABELS[task.status]
                  : item.employeeStatus
                    ? EMPLOYEE_WORK_STATUS_LABELS[item.employeeStatus]
                    : item.status.replace(/_/g, " ");
              const statusStyle =
                item.kind === "TASK"
                  ? task
                    ? TASK_STATUS_STYLES[task.status]
                    : WORK_ITEM_STATUS_STYLES[item.status]
                  : WORK_ITEM_STATUS_STYLES[item.status];

              return (
              <li
                key={item.focusKey}
                id={item.focusKey}
                className={cn(
                  "px-4 py-4",
                  isFocused && "bg-orange/5 ring-2 ring-inset ring-orange/30"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-navy">{item.title}</p>
                      <span className="rounded-full border border-border bg-canvas px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {WORK_ITEM_KIND_LABELS[item.kind]}
                      </span>
                    </div>
                    {tab === "team" && item.assignee ? (
                      <p className="mt-1 text-sm text-muted-foreground">
                        Assigned to{" "}
                        {formatFullName(
                          item.assignee.firstName,
                          item.assignee.lastName
                        )}
                      </p>
                    ) : null}
                    {item.description ? (
                      <p className="mt-2 text-sm text-navy/80">{item.description}</p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                      {item.kind !== "TASK" ? (
                        <span className="rounded-full border border-border px-2 py-0.5">
                          Ops: {item.meta.operationalStatus?.replace(/_/g, " ")}
                        </span>
                      ) : null}
                      {item.meta.location ? (
                        <span>{item.meta.location}</span>
                      ) : null}
                      {item.meta.vehicleLabel ? (
                        <span>Vehicle: {item.meta.vehicleLabel}</span>
                      ) : null}
                      {item.dueDate ? <span>Due {item.dueDate}</span> : null}
                      {task?.priority ? (
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 font-semibold",
                            TASK_PRIORITY_STYLES[task.priority]
                          )}
                        >
                          {TASK_PRIORITY_LABELS[task.priority]}
                        </span>
                      ) : null}
                    </div>
                    {task?.status === "COMPLETED" && task.completionNotes ? (
                      <p className="mt-2 text-sm text-navy/80">
                        Notes: {task.completionNotes}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-xs font-semibold",
                        statusStyle
                      )}
                    >
                      {statusLabel}
                    </span>
                    {tab === "mine" && isWorkItemOpen(item) ? (
                      <div className="flex flex-wrap justify-end gap-2">
                        {item.kind === "TASK" && task ? (
                          <>
                            {task.status === "PENDING" ? (
                              <button
                                type="button"
                                onClick={() => void updateOwnStatus(task.id)}
                                className="rounded-lg border border-border px-2 py-1 text-xs font-medium text-navy hover:bg-muted/50"
                              >
                                Start
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => setCompleteTask(task)}
                              className="rounded-lg bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              Complete
                            </button>
                          </>
                        ) : null}
                        {item.kind === "SHIFT" || item.kind === "DISPATCH" ? (
                          <>
                            {item.employeeStatus === "PENDING" ? (
                              <button
                                type="button"
                                onClick={() => void updateWorkItemStatus(item, "ACKNOWLEDGED")}
                                className="rounded-lg border border-border px-2 py-1 text-xs font-medium text-navy hover:bg-muted/50"
                              >
                                Accept
                              </button>
                            ) : null}
                            {item.employeeStatus === "ACKNOWLEDGED" ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateWorkItemStatus(
                                    item,
                                    item.kind === "DISPATCH" ? "IN_PROGRESS" : "IN_PROGRESS"
                                  )
                                }
                                className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                              >
                                {item.kind === "DISPATCH" ? "On route" : "On shift"}
                              </button>
                            ) : null}
                            {item.employeeStatus === "IN_PROGRESS" ? (
                              <button
                                type="button"
                                onClick={() => void updateWorkItemStatus(item, "COMPLETED")}
                                className="rounded-lg bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                {item.kind === "DISPATCH" ? "Delivered" : "Done"}
                              </button>
                            ) : null}
                            {item.employeeStatus &&
                            ["PENDING", "ACKNOWLEDGED", "IN_PROGRESS"].includes(
                              item.employeeStatus
                            ) ? (
                              <button
                                type="button"
                                onClick={() => void updateWorkItemStatus(item, "UNABLE")}
                                className="rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                              >
                                Unable
                              </button>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    ) : null}
                    {isManager &&
                    tab === "team" &&
                    item.kind === "TASK" &&
                    task &&
                    task.status !== "COMPLETED" &&
                    task.status !== "CANCELLED" ? (
                      <button
                        type="button"
                        onClick={() => void cancelTask(task.id)}
                        className="rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Cancel
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            );
            })}
          </ul>
        )}
      </div>

      {completeTask ? (
        <TaskCompleteDialog
          task={completeTask}
          open={Boolean(completeTask)}
          onClose={() => setCompleteTask(null)}
          onCompleted={handleTaskCompleted}
        />
      ) : null}
    </div>
  );
}
