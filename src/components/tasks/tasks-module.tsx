"use client";

import { CheckSquare, Plus, RefreshCw } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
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
import { cn } from "@/lib/utils";

type EmployeeOption = {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
};

type TasksModuleProps = {
  role: UserRole;
  initialMyTasks: TaskRecord[];
  initialTeamTasks?: TaskRecord[];
  employees?: EmployeeOption[];
  shiftOptions?: ShiftOption[];
  viewerName: string;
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
  initialMyTasks,
  initialTeamTasks = [],
  employees = [],
  shiftOptions = [],
  viewerName,
}: TasksModuleProps) {
  const isManager = role === "COMPANY_ADMIN" || role === "SUPERVISOR";
  const [tab, setTab] = useState<"mine" | "team">(isManager ? "team" : "mine");
  const [myTasks, setMyTasks] = useState(initialMyTasks);
  const [teamTasks, setTeamTasks] = useState(initialTeamTasks);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [completeTask, setCompleteTask] = useState<TaskRecord | null>(null);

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

  const visibleTasks = tab === "mine" ? myTasks : teamTasks;

  const filteredTasks = useMemo(() => {
    if (statusFilter === "all") return visibleTasks;
    if (statusFilter === "open") {
      return visibleTasks.filter(
        (task) => task.status === "PENDING" || task.status === "IN_PROGRESS"
      );
    }
    return visibleTasks.filter((task) => task.status === statusFilter);
  }, [statusFilter, visibleTasks]);

  const openCount = useMemo(
    () =>
      myTasks.filter(
        (task) => task.status === "PENDING" || task.status === "IN_PROGRESS"
      ).length,
    [myTasks]
  );

  const loadTasks = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      const myData = await apiClient<{ tasks: TaskRecord[] }>("/api/v1/tasks/me");
      setMyTasks(myData.tasks);

      if (isManager) {
        const teamData = await apiClient<{ tasks: TaskRecord[] }>("/api/v1/tasks");
        setTeamTasks(teamData.tasks);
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
      const merge = (list: TaskRecord[]) =>
        list.map((task) => (task.id === taskId ? data.task : task));
      setMyTasks(merge);
      setTeamTasks(merge);
      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update task.");
    }
  };

  const handleTaskCompleted = (task: TaskRecord) => {
    const merge = (list: TaskRecord[]) =>
      list.map((row) => (row.id === task.id ? task : row));
    setMyTasks(merge);
    setTeamTasks(merge);
    setMessage("Task completed with submission.");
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
      setMyTasks(merge);
      setTeamTasks(merge);
      setMessage("Task cancelled.");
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
              ? "Assign work to your team and track completion."
              : `View and complete tasks assigned to ${viewerName}.`}
          </p>
          {openCount > 0 ? (
            <p className="mt-2 text-sm font-medium text-navy">
              {openCount} open task{openCount === 1 ? "" : "s"} assigned to you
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
        {filteredTasks.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No tasks match this filter.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {filteredTasks.map((task) => (
              <li key={task.id} className="px-4 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-navy">{task.title}</p>
                    {tab === "team" ? (
                      <p className="mt-1 text-sm text-muted-foreground">
                        Assigned to{" "}
                        {formatFullName(
                          task.assignee.firstName,
                          task.assignee.lastName
                        )}
                      </p>
                    ) : null}
                    {task.description ? (
                      <p className="mt-2 text-sm text-navy/80">{task.description}</p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-xs font-semibold",
                          TASK_PRIORITY_STYLES[task.priority]
                        )}
                      >
                        {TASK_PRIORITY_LABELS[task.priority]}
                      </span>
                      {task.dueDate ? (
                        <span className="text-xs text-muted-foreground">
                          Due {task.dueDate}
                        </span>
                      ) : null}
                      {task.seriesId ? (
                        <span className="text-xs text-muted-foreground">
                          Recurring series
                        </span>
                      ) : null}
                      {task.shift ? (
                        <span className="text-xs text-muted-foreground">
                          Linked shift
                        </span>
                      ) : null}
                    </div>
                    {task.status === "COMPLETED" && task.completionNotes ? (
                      <p className="mt-2 text-sm text-navy/80">
                        Notes: {task.completionNotes}
                      </p>
                    ) : null}
                    {task.photos.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {task.photos.map((photo) => (
                          <a
                            key={photo.id}
                            href={photo.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block overflow-hidden rounded-md border border-border"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={photo.url}
                              alt="Task completion"
                              className="h-16 w-16 object-cover"
                            />
                          </a>
                        ))}
                      </div>
                    ) : null}
                    {task.signatureUrl ? (
                      <div className="mt-3">
                        <p className="text-xs font-medium text-muted-foreground">
                          Signature
                        </p>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={task.signatureUrl}
                          alt="Task signature"
                          className="mt-1 h-16 rounded border border-border bg-white"
                        />
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-xs font-semibold",
                        TASK_STATUS_STYLES[task.status]
                      )}
                    >
                      {TASK_STATUS_LABELS[task.status]}
                    </span>
                    {tab === "mine" &&
                    task.status !== "COMPLETED" &&
                    task.status !== "CANCELLED" ? (
                      <div className="flex gap-2">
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
                      </div>
                    ) : null}
                    {isManager &&
                    tab === "team" &&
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
            ))}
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
