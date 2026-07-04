"use client";

import { RefreshCw, Shield } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  PERMISSION_LABELS,
  SECURITY_PERMISSIONS,
  WORKFORCE_ROLE_LABELS,
  WORKFORCE_ROLE_SLUGS,
  type SecurityPermission,
  type SecurityPermissionMap,
  type WorkforceRoleSlug,
} from "@/lib/security/permissions";
import { cn } from "@/lib/utils";

type SecurityProfileRecord = {
  roleSlug: WorkforceRoleSlug;
  permissions: SecurityPermissionMap;
  isSystem: boolean;
};

const EDITABLE_ROLES = WORKFORCE_ROLE_SLUGS.filter((slug) => slug !== "ADMIN");

const PERMISSION_GROUPS: Array<{
  title: string;
  keys: SecurityPermission[];
}> = [
  {
    title: "Operations",
    keys: [
      "scheduling.manage",
      "dispatch.manage",
      "live_gps.view",
      "marketplace.manage",
      "tasks.manage",
    ],
  },
  {
    title: "Workforce & Fleet",
    keys: [
      "employees.view",
      "employees.manage",
      "vehicles.view",
      "vehicles.manage",
      "hr.manage",
    ],
  },
  {
    title: "Payroll & Reports",
    keys: [
      "payroll.export",
      "reports.view",
      "timesheets.approve",
      "leave.approve",
      "audit.view",
    ],
  },
  {
    title: "Communications",
    keys: [
      "communications.post",
      "communications.manage_groups",
      "communications.participate",
    ],
  },
  {
    title: "Field (mobile)",
    keys: [
      "field.schedule",
      "field.timecard",
      "field.inspections",
      "field.marketplace",
      "field.leave",
      "field.onboarding",
    ],
  },
  {
    title: "Administration",
    keys: [
      "settings.manage",
      "security_profiles.manage",
      "users.deactivate",
    ],
  },
];

export function SecurityProfilesSettingsPanel() {
  const [profiles, setProfiles] = useState<SecurityProfileRecord[]>([]);
  const [activeRole, setActiveRole] = useState<WorkforceRoleSlug>("SUPERVISOR");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const activeProfile = profiles.find((profile) => profile.roleSlug === activeRole);

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiClient<SecurityProfileRecord[]>("/api/v1/security/profiles");
      setProfiles(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load security profiles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  function togglePermission(permission: SecurityPermission) {
    if (!activeProfile || activeRole === "ADMIN") return;

    setProfiles((current) =>
      current.map((profile) =>
        profile.roleSlug === activeRole
          ? {
              ...profile,
              permissions: {
                ...profile.permissions,
                [permission]: !profile.permissions[permission],
              },
            }
          : profile
      )
    );
  }

  async function saveProfile() {
    if (!activeProfile || activeRole === "ADMIN") return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const updated = await apiClient<SecurityProfileRecord>("/api/v1/security/profiles", {
        method: "PATCH",
        body: JSON.stringify({
          roleSlug: activeRole,
          permissions: activeProfile.permissions,
        }),
      });

      setProfiles((current) =>
        current.map((profile) =>
          profile.roleSlug === updated.roleSlug ? updated : profile
        )
      );
      setMessage(`${WORKFORCE_ROLE_LABELS[activeRole]} profile saved.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save security profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-orange" />
            <div>
              <h2 className="text-lg font-semibold text-navy">Security Profiles</h2>
              <p className="text-sm text-muted-foreground">
                Configure what each workforce role can do. Admin always has full access.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadProfiles()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy hover:bg-canvas"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Refresh
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {WORKFORCE_ROLE_SLUGS.map((roleSlug) => (
            <button
              key={roleSlug}
              type="button"
              onClick={() => setActiveRole(roleSlug)}
              className={cn(
                "rounded-lg px-4 py-2 text-sm font-medium transition-colors",
                activeRole === roleSlug
                  ? "bg-navy text-white"
                  : "bg-canvas text-navy hover:bg-slate-200"
              )}
            >
              {WORKFORCE_ROLE_LABELS[roleSlug]}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {message ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-border bg-white p-8 text-center text-sm text-muted-foreground">
          Loading security profiles…
        </div>
      ) : activeRole === "ADMIN" ? (
        <div className="rounded-xl border border-border bg-white p-6 shadow-sm">
          <p className="text-sm text-muted-foreground">
            Company Admin always has full platform access. This profile cannot be edited.
          </p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {SECURITY_PERMISSIONS.map((permission) => (
              <li
                key={permission}
                className="rounded-lg border border-border bg-canvas/60 px-3 py-2 text-sm text-navy"
              >
                {PERMISSION_LABELS[permission]}
              </li>
            ))}
          </ul>
        </div>
      ) : activeProfile ? (
        <div className="space-y-4">
          {PERMISSION_GROUPS.map((group) => (
            <div
              key={group.title}
              className="rounded-xl border border-border bg-white p-6 shadow-sm"
            >
              <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {group.title}
              </h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {group.keys.map((permission) => (
                  <label
                    key={permission}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-3 hover:bg-canvas/50"
                  >
                    <input
                      type="checkbox"
                      checked={activeProfile.permissions[permission]}
                      onChange={() => togglePermission(permission)}
                      className="mt-0.5 h-4 w-4 rounded border-input text-orange focus:ring-orange"
                    />
                    <span className="text-sm text-navy">{PERMISSION_LABELS[permission]}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void saveProfile()}
              disabled={saving}
              className="rounded-lg bg-orange px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange/90 disabled:opacity-60"
            >
              {saving ? "Saving…" : `Save ${WORKFORCE_ROLE_LABELS[activeRole]} profile`}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-white p-6 text-sm text-muted-foreground shadow-sm">
          Could not load the {WORKFORCE_ROLE_LABELS[activeRole]} profile. Click Refresh to try
          again.
        </div>
      )}
    </div>
  );
}
