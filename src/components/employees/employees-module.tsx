"use client";

import { Download, Mail, Pencil, Plus, Search, Upload, UserX, X, FolderOpen } from "lucide-react";
import { downloadEmployeeImportTemplate } from "@/lib/import/download-template";
import { useCallback, useMemo, useRef, useState } from "react";
import { DriverLicenseUploads } from "@/components/employees/driver-license-uploads";
import { apiClient, ApiClientError } from "@/lib/api/client";
import { activationUrlForBrowser } from "@/lib/http/activation-url-client";
import { ROLE_LABELS } from "@/lib/auth/types";
import {
  ASSIGNABLE_EMPLOYEE_ROLES,
  employeeToFormValues,
  formatDate,
  formatFullName,
  formatRoleLabel,
  formValuesToPayload,
  getEmployeeAssignment,
  getEmployeeDisplayStatus,
  isLicenseExpired,
  isLicenseExpiringSoon,
  type EmployeeFormValues,
  type EmployeeRecord,
} from "@/lib/employees/types";
import {
  SCHEDULABLE_JOB_ROLES,
  SCHEDULABLE_JOB_ROLE_LABELS,
  formatSchedulableJobRoleLabel,
} from "@/lib/employees/job-roles";
import {
  WORKFORCE_ROLE_LABELS,
  WORKFORCE_ROLE_SLUGS,
  type WorkforceRoleSlug,
} from "@/lib/security/permissions";
import { getAccountStatusBadge } from "@/lib/employees/account-status";
import { getOnboardingStatusBadge } from "@/lib/hr/onboarding-status";
import { EmployeeHrPanel } from "@/components/employees/employee-hr-panel";
import { cn } from "@/lib/utils";

type EmployeesModuleProps = {
  initialEmployees: EmployeeRecord[];
  canManage: boolean;
  tenantName: string | null;
};

const EMPTY_FORM: EmployeeFormValues = {
  employeeCode: "",
  fullName: "",
  email: "",
  role: "EMPLOYEE",
  jobRole: "",
  driverLicense: "",
  licenseExpiration: "",
  phone: "",
  hourlyRate: "",
  overtimeRate: "",
  payrollId: "",
};

function normalizeActiveRoute(
  raw: Record<string, unknown> | null | undefined
): EmployeeRecord["activeRoute"] {
  if (!raw) return null;

  const vehicleRaw = raw.vehicle as Record<string, unknown> | null | undefined;

  return {
    id: raw.id as string,
    routeNumber: raw.routeNumber as string,
    status: raw.status as "PENDING" | "EN_ROUTE",
    origin: raw.origin as string,
    destination: raw.destination as string,
    vehicle: vehicleRaw
      ? {
          id: vehicleRaw.id as string,
          unitNumber: vehicleRaw.unitNumber as string,
          licensePlate: (vehicleRaw.licensePlate as string | null) ?? null,
        }
      : null,
  };
}

function normalizeEmployee(raw: Record<string, unknown>): EmployeeRecord {
  return {
    id: raw.id as string,
    tenantId: raw.tenantId as string,
    employeeCode: raw.employeeCode as string,
    firstName: raw.firstName as string,
    lastName: raw.lastName as string,
    email: raw.email as string,
    phone: (raw.phone as string | null) ?? null,
    role: raw.role as EmployeeRecord["role"],
    position: (raw.position as string | null) ?? null,
    jobRole: (raw.jobRole as EmployeeRecord["jobRole"]) ?? null,
    driverLicense: (raw.driverLicense as string | null) ?? null,
    licenseExpiration: raw.licenseExpiration
      ? new Date(raw.licenseExpiration as string).toISOString()
      : null,
    hourlyRate:
      raw.hourlyRate !== null && raw.hourlyRate !== undefined
        ? Number(raw.hourlyRate)
        : null,
    overtimeRate:
      raw.overtimeRate !== null && raw.overtimeRate !== undefined
        ? Number(raw.overtimeRate)
        : null,
    payrollId: (raw.payrollId as string | null) ?? null,
    isActive: raw.isActive as boolean,
    userId: (raw.userId as string | null) ?? null,
    accountStatus:
      (raw.accountStatus as EmployeeRecord["accountStatus"]) ?? "NONE",
    onboardingStatus:
      (raw.onboardingStatus as EmployeeRecord["onboardingStatus"]) ?? "NOT_STARTED",
    createdAt: new Date(raw.createdAt as string).toISOString(),
    updatedAt: new Date(raw.updatedAt as string).toISOString(),
    activeRoute: normalizeActiveRoute(raw.activeRoute as Record<string, unknown> | null),
  };
}

export function EmployeesModule({
  initialEmployees,
  canManage,
  tenantName,
}: EmployeesModuleProps) {
  const [employees, setEmployees] = useState(initialEmployees);
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EmployeeFormValues>(EMPTY_FORM);
  const [workforceRoles, setWorkforceRoles] = useState<WorkforceRoleSlug[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [hrPanelEmployee, setHrPanelEmployee] = useState<EmployeeRecord | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return employees.filter((employee) => {
      if (!showInactive && !employee.isActive) return false;
      if (!query) return true;
      const haystack = [
        formatFullName(employee.firstName, employee.lastName),
        employee.email,
        employee.employeeCode,
        employee.driverLicense ?? "",
        formatRoleLabel(employee.role),
        formatSchedulableJobRoleLabel(employee.jobRole),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [employees, search, showInactive]);

  const editingEmployee = useMemo(
    () => (editingId ? employees.find((row) => row.id === editingId) ?? null : null),
    [editingId, employees]
  );

  const refreshEmployees = useCallback(async () => {
    const data = await apiClient<Record<string, unknown>[]>("/api/v1/employees");
    setEmployees(data.map(normalizeEmployee));
  }, []);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setWorkforceRoles(["DRIVER"]);
    setError("");
    setPanelOpen(true);
  }

  async function openEdit(employee: EmployeeRecord) {
    setEditingId(employee.id);
    setForm(employeeToFormValues(employee));
    setWorkforceRoles([]);
    setError("");
    setPanelOpen(true);

    if (canManage && employee.userId) {
      try {
        const data = await apiClient<{ roleSlugs: WorkforceRoleSlug[] }>(
          `/api/v1/employees/${employee.id}/workforce-roles`
        );
        setWorkforceRoles(data.roleSlugs);
      } catch {
        setWorkforceRoles([]);
      }
    }
  }

  function closePanel() {
    setPanelOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setWorkforceRoles([]);
    setError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);

    try {
      const payload = formValuesToPayload(form);
      const code = form.employeeCode.trim();

      if (!editingId) {
        if (!/^[A-Za-z0-9]{1,6}$/i.test(code)) {
          setError("Employee ID must be 1–6 letters or numbers (e.g. 10, 56, AB12).");
          return;
        }
      } else if (
        code !== editingEmployee?.employeeCode &&
        !/^[A-Za-z0-9]{1,6}$/i.test(code)
      ) {
        setError("Employee ID must be 1–6 letters or numbers (e.g. 10, 56, AB12).");
        return;
      }

      if (!payload.firstName || !payload.lastName) {
        setError("Full name is required.");
        return;
      }

      if (editingId) {
        const updated = await apiClient<Record<string, unknown>>(
          `/api/v1/employees/${editingId}`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
          }
        );

        const linkedUserId = (updated.userId as string | null) ?? null;

        if (canManage && form.role === "EMPLOYEE" && workforceRoles.length > 0) {
          if (!linkedUserId) {
            setError(
              "Employee saved, but workforce roles require a login account. Send an invite first, then assign roles."
            );
            await refreshEmployees();
            return;
          }

          await apiClient(`/api/v1/employees/${editingId}/workforce-roles`, {
            method: "PATCH",
            body: JSON.stringify({ roleSlugs: workforceRoles }),
          });
        }
      } else {
        await apiClient("/api/v1/employees", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      await refreshEmployees();
      closePanel();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save employee");
    } finally {
      setSaving(false);
    }
  }

  async function handleInvite(employee: EmployeeRecord) {
    setInvitingId(employee.id);
    setImportNotice(null);

    try {
      const data = await apiClient<{
        activationUrl: string;
        expiresAt: string;
        message: string;
        smsSent?: boolean;
        smsError?: string | null;
        emailSent?: boolean;
        emailError?: string | null;
        tempPasswordIssued?: boolean;
      }>(`/api/v1/employees/${employee.id}/invite`, { method: "POST" });

      const shareUrl = activationUrlForBrowser(data.activationUrl);
      const expiry = new Date(data.expiresAt).toLocaleString();

      let copied = false;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(shareUrl);
          copied = true;
        } catch {
          copied = false;
        }
      }

      const linkNote = copied
        ? `Activation link copied — paste in a new tab or share with ${employee.email}.`
        : `Activation link: ${shareUrl}`;

      if (data.smsSent) {
        const emailNote = data.emailSent
          ? `Activation link emailed to ${employee.email}.`
          : data.emailError
            ? "Email could not be sent — share the copied activation link."
            : "";
        setImportNotice(
          `SMS temp password sent to ${employee.phone ?? "employee phone"}. ${emailNote} ${linkNote} Expires ${expiry}.`.replace(
            /\s+/g,
            " "
          )
        );
      } else if (data.smsError) {
        setImportNotice(`${data.message} ${linkNote} Expires ${expiry}.`);
      } else if (data.emailError) {
        setImportNotice(`${data.message} ${linkNote} Expires ${expiry}.`);
      } else if (data.tempPasswordIssued) {
        setImportNotice(
          `Temp password issued (check server logs in dev). ${linkNote} Expires ${expiry}.`
        );
      } else if (copied) {
        setImportNotice(`${data.message} Link copied for ${employee.email}. Expires ${expiry}.`);
      } else {
        setImportNotice(`${data.message} ${shareUrl}`);
      }

      await refreshEmployees();
    } catch (err) {
      setImportNotice(err instanceof Error ? err.message : "Failed to generate invite");
    } finally {
      setInvitingId(null);
    }
  }

  async function handleDeactivate(id: string) {
    if (!confirm("Deactivate this employee? They will be hidden from active lists.")) {
      return;
    }

    try {
      await apiClient(`/api/v1/employees/${id}`, { method: "DELETE" });
      await refreshEmployees();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to deactivate employee");
    }
  }

  function openCsvPicker() {
    setImportNotice(null);
    csvInputRef.current?.click();
  }

  async function handleCsvSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";

    if (!file) return;

    setImporting(true);
    setImportNotice(null);

    try {
      const { parseEmployeeImportFile } = await import("@/lib/employees/parse-import-file");
      const { rows, fileName } = await parseEmployeeImportFile(file);

      const data = await apiClient<{
        message: string;
        created: number;
        invalidRows: number;
        skipped: number;
        skippedEmails: string[];
        parseErrors: { rowNumber: number; message: string }[];
      }>("/api/v1/employees/bulk-import", {
        method: "POST",
        body: JSON.stringify({ rows, fileName }),
      });

      const parts = [data.message];
      if (data.invalidRows > 0) {
        parts.push(`${data.invalidRows} row(s) failed validation.`);
      }
      if (data.skipped > 0) {
        parts.push(
          `${data.skipped} duplicate email(s) skipped${data.skippedEmails.length ? `: ${data.skippedEmails.join(", ")}` : ""}.`
        );
      }

      setImportNotice(parts.join(" "));
      await refreshEmployees();
    } catch (err) {
      let message = err instanceof Error ? err.message : "Import failed";
      if (err instanceof ApiClientError && Array.isArray(err.details)) {
        const sample = err.details
          .slice(0, 3)
          .map((row) =>
            row && typeof row === "object" && "message" in row
              ? `Row ${(row as { rowNumber?: number }).rowNumber}: ${(row as { message: string }).message}`
              : ""
          )
          .filter(Boolean)
          .join(" ");
        if (sample) message = `${message} ${sample}`;
      }
      setImportNotice(message);
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">
            Employee Management
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {canManage
              ? `Create and manage workforce profiles${tenantName ? ` for ${tenantName}` : ""}.`
              : `Read-only team directory${tenantName ? ` for ${tenantName}` : ""}.`}
          </p>
          {canManage && (
            <p className="mt-2 text-xs text-muted-foreground">
              Import roster accepts the OLOG template CSV or Amazon&apos;s associate Excel export
              (.xlsx). Active rows need name and email; Position maps to Employee.
            </p>
          )}
          {!canManage && (
            <p className="mt-2 inline-flex rounded-full bg-navy/5 px-3 py-1 text-xs font-medium text-navy">
              Supervisor view — editing is restricted to Company Administrators
            </p>
          )}
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={handleCsvSelected}
            />
            <button
              type="button"
              onClick={() => downloadEmployeeImportTemplate()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-navy/20 bg-white px-4 py-2.5 text-sm font-semibold text-navy transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
            >
              <Download className="h-4 w-4" />
              Download Excel template
            </button>
            <button
              type="button"
              onClick={openCsvPicker}
              disabled={importing}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-navy/20 bg-white px-4 py-2.5 text-sm font-semibold text-navy transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <Upload className="h-4 w-4" />
              {importing ? "Importing…" : "Import roster"}
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground transition-colors hover:bg-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
            >
              <Plus className="h-4 w-4" />
              Add Employee
            </button>
          </div>
        )}
      </div>

      {importNotice && (
        <div
          className={cn(
            "rounded-lg border px-4 py-3 text-sm",
            importNotice.toLowerCase().includes("fail") ||
              importNotice.toLowerCase().includes("error") ||
              importNotice.toLowerCase().includes("invalid")
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          )}
        >
          {importNotice}
        </div>
      )}

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, license, or role…"
              className="w-full rounded-lg border border-input py-2 pl-9 pr-3 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-input text-orange focus:ring-orange"
            />
            Show inactive
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1200px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-canvas/80 text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Employee</th>
                <th className="px-4 py-3 font-semibold">Employee ID</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 font-semibold">Access</th>
                <th className="px-4 py-3 font-semibold">Job role</th>
                <th className="px-4 py-3 font-semibold">Assignment</th>
                <th className="px-4 py-3 font-semibold">Driver License</th>
                <th className="px-4 py-3 font-semibold">License Expiration</th>
                <th className="px-4 py-3 font-semibold">Portal Account</th>
                <th className="px-4 py-3 font-semibold">Onboarding</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={13}
                    className="px-4 py-12 text-center text-muted-foreground"
                  >
                    {employees.length === 0
                      ? "No employees yet. Add your first driver or team member."
                      : "No employees match your search."}
                  </td>
                </tr>
              ) : (
                filtered.map((employee) => {
                  const status = getEmployeeDisplayStatus(employee);
                  const assignment = getEmployeeAssignment(employee);
                  const portal = getAccountStatusBadge(employee.accountStatus);
                  const onboarding = getOnboardingStatusBadge(employee.onboardingStatus);

                  return (
                  <tr
                    key={employee.id}
                    className="border-b border-border last:border-0 hover:bg-canvas/50"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-navy">
                        {formatFullName(employee.firstName, employee.lastName)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-sm font-medium text-navy">
                        {employee.employeeCode}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{employee.email}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {employee.phone || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-navy/5 px-2.5 py-0.5 text-xs font-medium text-navy">
                        {formatRoleLabel(employee.role)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                          employee.jobRole
                            ? "bg-orange/10 text-orange"
                            : "bg-slate-100 text-muted-foreground"
                        )}
                      >
                        {formatSchedulableJobRoleLabel(employee.jobRole)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
                          assignment.className
                        )}
                      >
                        {assignment.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {employee.driverLicense || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          isLicenseExpired(employee.licenseExpiration) &&
                            "font-medium text-destructive",
                          isLicenseExpiringSoon(employee.licenseExpiration) &&
                            !isLicenseExpired(employee.licenseExpiration) &&
                            "font-medium text-orange"
                        )}
                      >
                        {formatDate(employee.licenseExpiration)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                          portal.className
                        )}
                      >
                        {portal.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setHrPanelEmployee(employee)}
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors hover:opacity-80",
                          onboarding.className
                        )}
                      >
                        {onboarding.label}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                          status.className
                        )}
                      >
                        {status.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setHrPanelEmployee(employee)}
                          className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-navy transition-colors hover:bg-muted"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          HR
                        </button>
                        {canManage && (
                          <>
                          <button
                            type="button"
                            onClick={() => openEdit(employee)}
                            className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-navy transition-colors hover:bg-muted"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          {employee.isActive && employee.accountStatus !== "ACTIVE" && (
                            <button
                              type="button"
                              onClick={() => handleInvite(employee)}
                              disabled={invitingId === employee.id}
                              className="inline-flex items-center gap-1 rounded-md border border-orange/30 px-2.5 py-1.5 text-xs font-medium text-orange transition-colors hover:bg-orange/5 disabled:opacity-60"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              {invitingId === employee.id ? "Generating…" : "Invite"}
                            </button>
                          )}
                          {employee.isActive && (
                            <button
                              type="button"
                              onClick={() => handleDeactivate(employee.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/5"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              Deactivate
                            </button>
                          )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {hrPanelEmployee && (
        <EmployeeHrPanel
          employee={hrPanelEmployee}
          onClose={() => setHrPanelEmployee(null)}
        />
      )}

      {panelOpen && canManage && (
        <>
          <div
            className="fixed inset-0 z-40 bg-navy/40 backdrop-blur-sm"
            onClick={closePanel}
            aria-hidden
          />
          <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="text-lg font-semibold text-navy">
                {editingId ? "Edit Employee" : "Add Employee"}
              </h3>
              <button
                type="button"
                onClick={closePanel}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-navy"
                aria-label="Close panel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto">
              <div className="space-y-4 p-5">
                <div>
                  <label htmlFor="employeeCode" className="block text-sm font-medium text-navy">
                    Employee ID <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="employeeCode"
                    required
                    maxLength={
                      form.employeeCode.length > 6 ? form.employeeCode.length : 6
                    }
                    title="1–6 letters or numbers (e.g. 10, 56, AB12)"
                    value={form.employeeCode}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        employeeCode: e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 6),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 font-mono text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    placeholder="e.g. 10, 56, AB12"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Up to 6 characters. Letters and numbers allowed
                    {editingEmployee &&
                    !/^[A-Za-z0-9]{1,6}$/i.test(editingEmployee.employeeCode)
                      ? " — replace the old EMP-U ID with a short one when ready."
                      : "."}
                  </p>
                </div>

                <div>
                  <label htmlFor="fullName" className="block text-sm font-medium text-navy">
                    Full Name <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="fullName"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    placeholder="Taylor Driver"
                  />
                </div>

                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-navy">
                    Email <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    placeholder="driver@company.com"
                  />
                </div>

                <div>
                  <label htmlFor="role" className="block text-sm font-medium text-navy">
                    Portal access <span className="text-destructive">*</span>
                  </label>
                  <select
                    id="role"
                    required
                    value={form.role}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        role: e.target.value as EmployeeFormValues["role"],
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  >
                    {ASSIGNABLE_EMPLOYEE_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Controls login permissions (admin, supervisor, or field employee).
                  </p>
                </div>

                <div>
                  <label htmlFor="jobRole" className="block text-sm font-medium text-navy">
                    Schedulable job role
                  </label>
                  <select
                    id="jobRole"
                    value={form.jobRole}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        jobRole: e.target.value as EmployeeFormValues["jobRole"],
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  >
                    <option value="">Not schedulable</option>
                    {SCHEDULABLE_JOB_ROLES.map((value) => (
                      <option key={value} value={value}>
                        {SCHEDULABLE_JOB_ROLE_LABELS[value]}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Only Driver and Dispatcher can be assigned to shifts.
                  </p>
                </div>

                {canManage && form.role === "EMPLOYEE" ? (
                  <div>
                    <p className="block text-sm font-medium text-navy">
                      Workforce security roles
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Assign multiple roles (e.g. Driver + Dispatcher). Permissions are combined.
                    </p>
                    <div className="mt-3 space-y-2">
                      {WORKFORCE_ROLE_SLUGS.filter((slug) => slug !== "ADMIN").map(
                        (roleSlug) => (
                          <label
                            key={roleSlug}
                            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-navy"
                          >
                            <input
                              type="checkbox"
                              checked={workforceRoles.includes(roleSlug)}
                              onChange={(e) => {
                                setWorkforceRoles((current) => {
                                  if (e.target.checked) {
                                    return [...new Set([...current, roleSlug])];
                                  }
                                  return current.filter((slug) => slug !== roleSlug);
                                });
                              }}
                              className="h-4 w-4 rounded border-input text-orange focus:ring-orange"
                            />
                            {WORKFORCE_ROLE_LABELS[roleSlug]}
                          </label>
                        )
                      )}
                    </div>
                  </div>
                ) : null}

                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-navy">
                    Phone
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    placeholder="+1 (555) 000-0000"
                  />
                </div>

                <div className="rounded-lg border border-border bg-canvas/60 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Logistics Compliance
                  </p>

                  <div className="mt-3 space-y-4">
                    <div>
                      <label
                        htmlFor="driverLicense"
                        className="block text-sm font-medium text-navy"
                      >
                        Driver&apos;s License Number
                      </label>
                      <input
                        id="driverLicense"
                        value={form.driverLicense}
                        onChange={(e) =>
                          setForm({ ...form, driverLicense: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                        placeholder="D1234567"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="licenseExpiration"
                        className="block text-sm font-medium text-navy"
                      >
                        License Expiration
                      </label>
                      <input
                        id="licenseExpiration"
                        type="date"
                        value={form.licenseExpiration}
                        onChange={(e) =>
                          setForm({ ...form, licenseExpiration: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                      />
                    </div>

                    {editingId ? (
                      <div className="border-t border-border pt-4">
                        <DriverLicenseUploads
                          employeeId={editingId}
                          licenseExpiration={form.licenseExpiration || undefined}
                          compact
                        />
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Save the employee first, then upload driver&apos;s license front and back
                        images.
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-canvas/60 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Payroll
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Used for gross pay calculations and provider exports (ADP, Gusto, etc.).
                  </p>

                  <div className="mt-3 space-y-4">
                    <div>
                      <label htmlFor="payrollId" className="block text-sm font-medium text-navy">
                        Payroll ID
                      </label>
                      <input
                        id="payrollId"
                        value={form.payrollId}
                        onChange={(e) => setForm({ ...form, payrollId: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                        placeholder="ADP File # or provider employee ID"
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="hourlyRate" className="block text-sm font-medium text-navy">
                          Hourly rate ($)
                        </label>
                        <input
                          id="hourlyRate"
                          type="number"
                          min="0"
                          step="0.01"
                          value={form.hourlyRate}
                          onChange={(e) => setForm({ ...form, hourlyRate: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                          placeholder="22.50"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="overtimeRate"
                          className="block text-sm font-medium text-navy"
                        >
                          Overtime rate ($)
                        </label>
                        <input
                          id="overtimeRate"
                          type="number"
                          min="0"
                          step="0.01"
                          value={form.overtimeRate}
                          onChange={(e) => setForm({ ...form, overtimeRate: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                          placeholder="33.75 (defaults to 1.5× hourly)"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {error && (
                  <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {error}
                  </p>
                )}
              </div>

              <div className="mt-auto flex gap-3 border-t border-border p-5">
                <button
                  type="button"
                  onClick={closePanel}
                  className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-navy transition-colors hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground transition-colors hover:bg-orange-hover disabled:opacity-60"
                >
                  {saving ? "Saving…" : editingId ? "Save Changes" : "Create Employee"}
                </button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
