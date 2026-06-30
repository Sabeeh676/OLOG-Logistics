"use client";

import { Building2, Plus, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { AdminTenantRecord } from "@/lib/admin/tenants";
import { formatAppDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type TenantsAdminModuleProps = {
  initialTenants: AdminTenantRecord[];
};

type ProvisionFormState = {
  name: string;
  slug: string;
  adminEmail: string;
  adminFirstName: string;
  adminLastName: string;
};

const EMPTY_FORM: ProvisionFormState = {
  name: "",
  slug: "",
  adminEmail: "",
  adminFirstName: "",
  adminLastName: "",
};

/** Use the site you are on, not a stale APP_URL from Netlify env. */
function activationUrlForBrowser(url: string): string {
  if (!url || typeof window === "undefined") return url;
  try {
    const parsed = new URL(url);
    return `${window.location.origin}${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

export function TenantsAdminModule({ initialTenants }: TenantsAdminModuleProps) {
  const [tenants, setTenants] = useState(initialTenants);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [provisionForm, setProvisionForm] = useState<ProvisionFormState>(EMPTY_FORM);
  const [activationUrl, setActivationUrl] = useState("");
  const [resendingId, setResendingId] = useState<string | null>(null);

  const loadTenants = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      const data = await apiClient<{ tenants: AdminTenantRecord[] }>(
        "/api/v1/admin/tenants"
      );
      setTenants(data.tenants);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tenants.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  const toggleTenant = useCallback(async (tenant: AdminTenantRecord) => {
    setUpdatingId(tenant.id);
    setError("");
    setMessage("");
    try {
      const data = await apiClient<{ tenant: AdminTenantRecord; message: string }>(
        `/api/v1/admin/tenants/${tenant.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ isActive: !tenant.isActive }),
        }
      );
      setTenants((current) =>
        current.map((row) => (row.id === data.tenant.id ? data.tenant : row))
      );
      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update tenant.");
    } finally {
      setUpdatingId(null);
    }
  }, []);

  const closeProvisionModal = useCallback(() => {
    if (provisioning) return;
    setShowProvisionModal(false);
    setProvisionForm(EMPTY_FORM);
    setActivationUrl("");
  }, [provisioning]);

  const submitProvision = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setProvisioning(true);
      setError("");
      setMessage("");
      setActivationUrl("");

      try {
        const payload = {
          name: provisionForm.name.trim(),
          adminEmail: provisionForm.adminEmail.trim(),
          adminFirstName: provisionForm.adminFirstName.trim(),
          adminLastName: provisionForm.adminLastName.trim(),
          ...(provisionForm.slug.trim()
            ? { slug: provisionForm.slug.trim().toLowerCase() }
            : {}),
        };

        const data = await apiClient<{
          tenant: AdminTenantRecord;
          activationUrl: string;
          message: string;
        }>("/api/v1/admin/tenants", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        setTenants((current) => [data.tenant, ...current]);
        setMessage(data.message);
        setActivationUrl(activationUrlForBrowser(data.activationUrl));
        setProvisionForm(EMPTY_FORM);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to provision tenant.");
      } finally {
        setProvisioning(false);
      }
    },
    [provisionForm]
  );

  const resendAdminInvite = useCallback(async (tenant: AdminTenantRecord) => {
    setResendingId(tenant.id);
    setError("");
    setMessage("");
    setActivationUrl("");

    try {
      const data = await apiClient<{
        activationUrl: string;
        adminEmail: string;
        message: string;
      }>(`/api/v1/admin/tenants/${tenant.id}/resend-invite`, {
        method: "POST",
      });

      setMessage(data.message);
      setActivationUrl(data.activationUrl);

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(data.activationUrl);
        setMessage(`${data.message} Link copied to clipboard.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resend admin invite.");
    } finally {
      setResendingId(null);
    }
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="h-6 w-6 text-orange" />
            <h2 className="text-2xl font-bold tracking-tight text-navy">Tenant Management</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Global view of all companies on the OLOG platform.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setShowProvisionModal(true);
              setError("");
              setMessage("");
              setActivationUrl("");
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-orange px-3 py-2 text-sm font-semibold text-orange-foreground hover:bg-orange-hover"
          >
            <Plus className="h-4 w-4" />
            Provision New Tenant
          </button>
          <Link
            href="/admin/audit"
            className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy hover:bg-muted/50"
          >
            Global audit log
          </Link>
          <button
            type="button"
            onClick={() => void loadTenants()}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy hover:bg-muted/50"
          >
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            Refresh
          </button>
        </div>
      </div>

      {message ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>
      ) : null}
      {activationUrl ? (
        <div className="rounded-lg border border-orange/30 bg-orange/5 px-3 py-3 text-sm text-navy">
          <p className="font-semibold">Company admin activation link</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Share this with the company administrator (email is off in pilot mode).
          </p>
          <p className="mt-2 break-all font-mono text-xs">{activationUrl}</p>
        </div>
      ) : null}
      {error ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Registered</th>
              <th className="px-4 py-3">Employees</th>
              <th className="px-4 py-3">Admin</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {tenants.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  No tenants yet. Provision your first company to get started.
                </td>
              </tr>
            ) : (
              tenants.map((tenant) => (
                <tr key={tenant.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <p className="font-medium text-navy">{tenant.name}</p>
                    <p className="text-xs text-muted-foreground">{tenant.slug}</p>
                  </td>
                  <td className="px-4 py-3">{formatAppDate(tenant.createdAt)}</td>
                  <td className="px-4 py-3">{tenant.employeeCount}</td>
                  <td className="px-4 py-3">
                    {tenant.slug === "olog-platform" ? (
                      <span className="text-xs text-muted-foreground">Platform</span>
                    ) : tenant.adminEmail ? (
                      <div>
                        <p className="text-xs text-navy">{tenant.adminEmail}</p>
                        <p className="text-xs text-muted-foreground">
                          {tenant.adminActivated ? "Activated" : "Invite pending"}
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-semibold",
                        tenant.isActive
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-red-50 text-red-700"
                      )}
                    >
                      {tenant.isActive ? "Active" : "Suspended"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      {tenant.slug !== "olog-platform" &&
                      tenant.adminEmail &&
                      !tenant.adminActivated ? (
                        <button
                          type="button"
                          disabled={resendingId === tenant.id}
                          onClick={() => void resendAdminInvite(tenant)}
                          className="rounded-lg border border-orange/40 bg-orange/5 px-3 py-1.5 text-xs font-semibold text-orange hover:bg-orange/10 disabled:opacity-60"
                        >
                          {resendingId === tenant.id ? "Generating…" : "Resend invite"}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={updatingId === tenant.id}
                        onClick={() => void toggleTenant(tenant)}
                        className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:bg-muted/50 disabled:opacity-60"
                      >
                        {updatingId === tenant.id
                          ? "Saving…"
                          : tenant.isActive
                            ? "Suspend"
                            : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showProvisionModal ? (
        <>
          <button
            type="button"
            aria-label="Close provision dialog"
            className="fixed inset-0 z-40 bg-navy/40 backdrop-blur-sm"
            onClick={closeProvisionModal}
          />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="provision-tenant-title"
              className="w-full max-w-lg rounded-xl border border-border bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 id="provision-tenant-title" className="text-lg font-bold text-navy">
                    Provision New Tenant
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Creates the company workspace, default settings, and sends an admin invite.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeProvisionModal}
                  disabled={provisioning}
                  className="rounded-lg p-1 text-muted-foreground hover:bg-muted disabled:opacity-60"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={(event) => void submitProvision(event)} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="tenant-name" className="block text-sm font-medium text-navy">
                    Company name
                  </label>
                  <input
                    id="tenant-name"
                    value={provisionForm.name}
                    onChange={(event) =>
                      setProvisionForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    required
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    placeholder="Acme Freight Co."
                  />
                </div>

                <div>
                  <label htmlFor="tenant-slug" className="block text-sm font-medium text-navy">
                    Slug (optional)
                  </label>
                  <input
                    id="tenant-slug"
                    value={provisionForm.slug}
                    onChange={(event) =>
                      setProvisionForm((current) => ({
                        ...current,
                        slug: event.target.value,
                      }))
                    }
                    pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    placeholder="acme-freight"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Lowercase letters, numbers, and hyphens. Auto-generated from the company name if
                    left blank.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="admin-first-name"
                      className="block text-sm font-medium text-navy"
                    >
                      Admin first name
                    </label>
                    <input
                      id="admin-first-name"
                      value={provisionForm.adminFirstName}
                      onChange={(event) =>
                        setProvisionForm((current) => ({
                          ...current,
                          adminFirstName: event.target.value,
                        }))
                      }
                      required
                      className="mt-1 w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-last-name"
                      className="block text-sm font-medium text-navy"
                    >
                      Admin last name
                    </label>
                    <input
                      id="admin-last-name"
                      value={provisionForm.adminLastName}
                      onChange={(event) =>
                        setProvisionForm((current) => ({
                          ...current,
                          adminLastName: event.target.value,
                        }))
                      }
                      required
                      className="mt-1 w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-email" className="block text-sm font-medium text-navy">
                    Tenant admin email
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    value={provisionForm.adminEmail}
                    onChange={(event) =>
                      setProvisionForm((current) => ({
                        ...current,
                        adminEmail: event.target.value,
                      }))
                    }
                    required
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    placeholder="admin@company.com"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={closeProvisionModal}
                    disabled={provisioning}
                    className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-navy hover:bg-muted/50 disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={provisioning}
                    className="rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
                  >
                    {provisioning ? "Provisioning…" : "Provision tenant"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
