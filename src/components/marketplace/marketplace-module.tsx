"use client";

import { Calendar, Check, Repeat, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { formatFullName } from "@/lib/employees/types";
import {
  formatShiftLabel,
  type OpenShiftRecord,
  type ShiftClaimRecord,
  type ShiftSwapRecord,
} from "@/lib/shifts/marketplace-types";
import { formatAppShiftTimeRange } from "@/lib/format/date";
import { DEFAULT_SHIFT_TYPE, parseWorkShiftType } from "@/lib/shifts/shift-types";
import { type AssignableShiftEmployee, type ShiftRecord } from "@/lib/shifts/types";
import { cn } from "@/lib/utils";

type MarketplaceModuleProps = {
  canApprove: boolean;
  canDirectAssign: boolean;
  showEmployeeActions: boolean;
  isManagerView: boolean;
  employees: AssignableShiftEmployee[];
  initialOpenShifts: OpenShiftRecord[];
  initialMyShifts: ShiftRecord[];
  initialTeamShifts: ShiftRecord[];
  initialClaims: ShiftClaimRecord[];
  initialSwaps: ShiftSwapRecord[];
};

function normalizeOpenShift(raw: Record<string, unknown>): OpenShiftRecord {
  return {
    id: raw.id as string,
    tenantId: raw.tenantId as string,
    startTime: String(raw.startTime),
    endTime: String(raw.endTime),
    status: raw.status as OpenShiftRecord["status"],
    assignedEmployeeId: (raw.assignedEmployeeId as string | null) ?? null,
    locationId: (raw.locationId as string | null) ?? null,
    location: (raw.location as string | null) ?? null,
    notes: (raw.notes as string | null) ?? null,
    shiftType: parseWorkShiftType(raw.shiftType, DEFAULT_SHIFT_TYPE),
    breakMinutes: (raw.breakMinutes as number) ?? 0,
    isOpen: (raw.isOpen as boolean) ?? true,
    publishedAt: (raw.publishedAt as string | null) ?? null,
    isDraft: raw.isDraft === true || raw.publishedAt == null,
    createdAt: String(raw.createdAt),
    updatedAt: String(raw.updatedAt),
    employee: null,
    claimCount: (raw.claimCount as number) ?? 0,
    myClaimStatus: (raw.myClaimStatus as OpenShiftRecord["myClaimStatus"]) ?? null,
  };
}

function normalizeMyShift(raw: Record<string, unknown>): ShiftRecord {
  return {
    id: raw.id as string,
    tenantId: raw.tenantId as string,
    startTime: String(raw.startTime),
    endTime: String(raw.endTime),
    status: raw.status as ShiftRecord["status"],
    assignedEmployeeId: (raw.assignedEmployeeId as string | null) ?? null,
    locationId: (raw.locationId as string | null) ?? null,
    location: (raw.location as string | null) ?? null,
    notes: (raw.notes as string | null) ?? null,
    shiftType: parseWorkShiftType(raw.shiftType, DEFAULT_SHIFT_TYPE),
    breakMinutes: (raw.breakMinutes as number) ?? 0,
    isOpen: false,
    publishedAt: (raw.publishedAt as string | null) ?? null,
    isDraft: raw.isDraft === true || raw.publishedAt == null,
    createdAt: String(raw.createdAt),
    updatedAt: String(raw.updatedAt),
    employee: null,
  };
}

export function MarketplaceModule({
  canApprove,
  canDirectAssign,
  showEmployeeActions,
  isManagerView,
  employees,
  initialOpenShifts,
  initialMyShifts,
  initialTeamShifts,
  initialClaims,
  initialSwaps,
}: MarketplaceModuleProps) {
  const [openShifts, setOpenShifts] = useState(initialOpenShifts);
  const [myShifts, setMyShifts] = useState(initialMyShifts);
  const [teamShifts, setTeamShifts] = useState(initialTeamShifts);
  const [claims, setClaims] = useState(initialClaims);
  const [swaps, setSwaps] = useState(initialSwaps);
  const [assignSelections, setAssignSelections] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [swapShiftId, setSwapShiftId] = useState("");
  const [swapTargetId, setSwapTargetId] = useState("");

  const refresh = useCallback(async () => {
    const requests: Promise<unknown>[] = [
      apiClient<Record<string, unknown>[]>("/api/v1/shift-marketplace/open-shifts"),
      apiClient<Record<string, unknown>[]>("/api/v1/shift-marketplace/claims"),
      apiClient<Record<string, unknown>[]>("/api/v1/shift-marketplace/swaps"),
    ];

    if (showEmployeeActions) {
      requests.splice(1, 0, apiClient<Record<string, unknown>[]>("/api/v1/shifts/me"));
    }

    const results = await Promise.all(requests);

    let index = 0;
    const open = results[index++] as Record<string, unknown>[];
    setOpenShifts(open.map(normalizeOpenShift));

    if (showEmployeeActions) {
      const mine = results[index++] as Record<string, unknown>[];
      setMyShifts(mine.map(normalizeMyShift));
    }

    const claimData = results[index++] as ShiftClaimRecord[];
    const swapData = results[index++] as ShiftSwapRecord[];
    setClaims(claimData);
    setSwaps(swapData);
  }, [showEmployeeActions]);

  async function claimShift(shiftId: string) {
    setBusyId(shiftId);
    setNotice("");
    try {
      await apiClient("/api/v1/shift-marketplace/open-shifts", {
        method: "POST",
        body: JSON.stringify({ shiftId }),
      });
      setNotice("Claim submitted — awaiting supervisor approval.");
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to claim shift");
    } finally {
      setBusyId(null);
    }
  }

  async function assignShiftDirectly(shiftId: string) {
    const employeeId = assignSelections[shiftId];
    if (!employeeId) {
      setNotice("Select an employee to assign.");
      return;
    }

    const selected = employees.find((employee) => employee.id === employeeId);
    if (selected && !selected.compliant) {
      setNotice("Selected employee is non-compliant and cannot be assigned.");
      return;
    }

    setBusyId(shiftId);
    setNotice("");
    try {
      await apiClient(`/api/v1/shifts/${shiftId}`, {
        method: "PATCH",
        body: JSON.stringify({
          assignedEmployeeId: employeeId,
          isOpen: false,
          status: "ASSIGNED",
        }),
      });
      setNotice("Shift assigned directly — employee notified by email.");
      setAssignSelections((current) => {
        const next = { ...current };
        delete next[shiftId];
        return next;
      });
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to assign shift");
    } finally {
      setBusyId(null);
    }
  }

  async function reviewClaim(id: string, status: "APPROVED" | "REJECTED") {
    setBusyId(id);
    try {
      await apiClient(`/api/v1/shift-marketplace/claims/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice(status === "APPROVED" ? "Claim approved and shift assigned." : "Claim rejected.");
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to update claim");
    } finally {
      setBusyId(null);
    }
  }

  async function requestSwap() {
    if (!swapShiftId || !swapTargetId) {
      setNotice("Select your shift and a target shift to swap.");
      return;
    }
    setBusyId("swap");
    try {
      await apiClient("/api/v1/shift-marketplace/swaps", {
        method: "POST",
        body: JSON.stringify({
          requesterShiftId: swapShiftId,
          targetShiftId: swapTargetId,
        }),
      });
      setNotice("Swap request submitted — awaiting supervisor approval.");
      setSwapShiftId("");
      setSwapTargetId("");
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to request swap");
    } finally {
      setBusyId(null);
    }
  }

  async function reviewSwap(id: string, status: "APPROVED" | "REJECTED") {
    setBusyId(id);
    try {
      await apiClient(`/api/v1/shift-marketplace/swaps/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice(status === "APPROVED" ? "Swap approved and schedules updated." : "Swap rejected.");
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to update swap");
    } finally {
      setBusyId(null);
    }
  }

  const pendingSwaps = swaps.filter(
    (s) => s.status === "PENDING_APPROVAL" || s.status === "REQUESTED"
  );

  const compliantEmployees = employees.filter((employee) => employee.compliant);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">
            {isManagerView ? "Open Shifts Board" : "Shift Marketplace"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {isManagerView
              ? "Assign open shifts to employees or review claims and swaps. Use Scheduling to create new shifts."
              : "Claim open shifts or request swaps. Supervisor approval is required before assignment."}
          </p>
        </div>
        {isManagerView ? (
          <Link
            href="/dashboard/scheduling"
            className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90"
          >
            <Calendar className="h-4 w-4" />
            Create shifts in Scheduling
          </Link>
        ) : null}
      </div>

      {notice && (
        <div
          className={cn(
            "rounded-lg border px-4 py-3 text-sm",
            notice.toLowerCase().includes("fail") || notice.toLowerCase().includes("error")
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          )}
        >
          {notice}
        </div>
      )}

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="border-b border-border p-4">
          <h3 className="text-lg font-semibold text-navy">Open Shifts</h3>
          {canDirectAssign ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Assign an employee directly — no claim approval needed.
            </p>
          ) : null}
        </div>
        <div className="divide-y divide-border">
          {openShifts.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No open shifts available.
              {isManagerView ? (
                <>
                  {" "}
                  <Link href="/dashboard/scheduling" className="font-medium text-orange hover:underline">
                    Create one in Scheduling
                  </Link>
                  .
                </>
              ) : null}
            </p>
          ) : (
            openShifts.map((shift) => (
              <div
                key={shift.id}
                className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div>
                  <p className="font-medium text-navy">
                    {formatShiftLabel(shift.startTime, shift.endTime, shift.location)}
                  </p>
                  {shift.claimCount > 0 && canApprove ? (
                    <p className="mt-1 text-xs text-amber-700">
                      {shift.claimCount} pending claim(s) — assign directly or approve below
                    </p>
                  ) : null}
                  {showEmployeeActions && shift.myClaimStatus === "PENDING" ? (
                    <p className="mt-1 text-xs font-medium text-amber-700">Claim pending approval</p>
                  ) : null}
                </div>

                {canDirectAssign ? (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <select
                      value={assignSelections[shift.id] ?? ""}
                      onChange={(event) =>
                        setAssignSelections((current) => ({
                          ...current,
                          [shift.id]: event.target.value,
                        }))
                      }
                      className="min-w-[12rem] rounded-lg border border-input px-3 py-2 text-sm"
                    >
                      <option value="">Assign employee…</option>
                      {compliantEmployees.map((employee) => (
                        <option key={employee.id} value={employee.id}>
                          {employee.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busyId === shift.id || !assignSelections[shift.id]}
                      onClick={() => void assignShiftDirectly(shift.id)}
                      className="rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-orange-foreground disabled:opacity-60"
                    >
                      Assign
                    </button>
                  </div>
                ) : null}

                {showEmployeeActions ? (
                  <button
                    type="button"
                    disabled={
                      busyId === shift.id ||
                      shift.myClaimStatus === "PENDING" ||
                      shift.myClaimStatus === "APPROVED"
                    }
                    onClick={() => void claimShift(shift.id)}
                    className="rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-orange-foreground disabled:opacity-60"
                  >
                    {shift.myClaimStatus === "PENDING" ? "Pending" : "Claim Shift"}
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>
      </div>

      {showEmployeeActions ? (
        <div className="rounded-xl border border-border bg-white shadow-sm">
          <div className="border-b border-border p-4">
            <h3 className="flex items-center gap-2 text-lg font-semibold text-navy">
              <Repeat className="h-5 w-5 text-orange" />
              Request Shift Swap
            </h3>
          </div>
          <div className="space-y-3 p-4">
            <select
              value={swapShiftId}
              onChange={(e) => setSwapShiftId(e.target.value)}
              className="w-full rounded-lg border border-input px-3 py-2 text-sm"
            >
              <option value="">Your assigned shift…</option>
              {myShifts.map((shift) => (
                <option key={shift.id} value={shift.id}>
                  {formatAppShiftTimeRange(shift.startTime, shift.endTime)}
                </option>
              ))}
            </select>
            <select
              value={swapTargetId}
              onChange={(e) => setSwapTargetId(e.target.value)}
              className="w-full rounded-lg border border-input px-3 py-2 text-sm"
            >
              <option value="">Target shift to swap with…</option>
              {teamShifts.map((shift) => (
                <option key={shift.id} value={shift.id}>
                  {shift.employee
                    ? `${formatFullName(shift.employee.firstName, shift.employee.lastName)} · `
                    : ""}
                  {formatAppShiftTimeRange(shift.startTime, shift.endTime)}
                  {shift.location ? ` · ${shift.location}` : ""}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busyId === "swap"}
              onClick={() => void requestSwap()}
              className="w-full rounded-lg border border-navy/20 bg-white px-4 py-2.5 text-sm font-semibold text-navy hover:bg-muted disabled:opacity-60 sm:w-auto"
            >
              Submit Swap Request
            </button>
          </div>
        </div>
      ) : null}

      {canApprove && (
        <>
          <div className="rounded-xl border border-border bg-white shadow-sm">
            <div className="border-b border-border p-4">
              <h3 className="text-lg font-semibold text-navy">Pending Claims</h3>
            </div>
            <div className="divide-y divide-border">
              {claims.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">No pending claims.</p>
              ) : (
                claims.map((claim) => (
                  <div
                    key={claim.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium text-navy">
                        {formatFullName(claim.employee.firstName, claim.employee.lastName)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {formatShiftLabel(
                          claim.shift.startTime,
                          claim.shift.endTime,
                          claim.shift.location
                        )}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busyId === claim.id}
                        onClick={() => void reviewClaim(claim.id, "APPROVED")}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800"
                      >
                        <Check className="h-3 w-3" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === claim.id}
                        onClick={() => void reviewClaim(claim.id, "REJECTED")}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <X className="h-3 w-3" />
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-white shadow-sm">
            <div className="border-b border-border p-4">
              <h3 className="text-lg font-semibold text-navy">Pending Swaps</h3>
            </div>
            <div className="divide-y divide-border">
              {pendingSwaps.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">No pending swaps.</p>
              ) : (
                pendingSwaps.map((swap) => (
                  <div
                    key={swap.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium text-navy">
                        {formatFullName(swap.requester.firstName, swap.requester.lastName)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {formatShiftLabel(
                          swap.requesterShift.startTime,
                          swap.requesterShift.endTime,
                          swap.requesterShift.location
                        )}
                        {swap.targetShift
                          ? ` ↔ ${formatShiftLabel(swap.targetShift.startTime, swap.targetShift.endTime, swap.targetShift.location)}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busyId === swap.id}
                        onClick={() => void reviewSwap(swap.id, "APPROVED")}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === swap.id}
                        onClick={() => void reviewSwap(swap.id, "REJECTED")}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
