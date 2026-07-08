"use client";

import { Layers, ListChecks, Plus, Save, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  MAINTENANCE_ALERT_LEVEL_CLASSES,
  MAINTENANCE_ALERT_LEVEL_LABELS,
  type CatalogItemRecord,
  type MaintenanceProfileRecord,
} from "@/lib/fleet/catalog-types";
import { MAINTENANCE_CATALOG_CATEGORIES } from "@/lib/fleet/catalog-seed";
import type { MaintenanceAlertLevel } from "@/generated/prisma/client";
import { cn } from "@/lib/utils";

type FleetSetupPanelProps = {
  canManage: boolean;
};

type DraftProfileItem = {
  catalogItemId: string;
  intervalMiles: string;
  alertLevel: MaintenanceAlertLevel;
};

const ALERT_LEVELS: MaintenanceAlertLevel[] = ["LOW", "NORMAL", "MEDIUM", "HIGH"];

export function FleetSetupPanel({ canManage }: FleetSetupPanelProps) {
  const [view, setView] = useState<"catalog" | "profiles">("profiles");
  const [catalog, setCatalog] = useState<CatalogItemRecord[]>([]);
  const [profiles, setProfiles] = useState<MaintenanceProfileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [newCategory, setNewCategory] = useState<string>(MAINTENANCE_CATALOG_CATEGORIES[0]);
  const [newItemName, setNewItemName] = useState("");

  const [profileName, setProfileName] = useState("");
  const [profileDescription, setProfileDescription] = useState("");
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [draftItems, setDraftItems] = useState<DraftProfileItem[]>([]);
  const [selectedCatalogId, setSelectedCatalogId] = useState("");
  const [selectedInterval, setSelectedInterval] = useState("10000");
  const [selectedAlertLevel, setSelectedAlertLevel] = useState<MaintenanceAlertLevel>("NORMAL");
  const [saving, setSaving] = useState(false);

  const activeCatalog = useMemo(
    () => catalog.filter((item) => item.isActive),
    [catalog]
  );

  const catalogByCategory = useMemo(() => {
    const map = new Map<string, CatalogItemRecord[]>();
    for (const item of catalog) {
      const bucket = map.get(item.category) ?? [];
      bucket.push(item);
      map.set(item.category, bucket);
    }
    return map;
  }, [catalog]);

  const refresh = useCallback(async () => {
    setError("");
    try {
      const [catalogData, profileData] = await Promise.all([
        apiClient<CatalogItemRecord[]>("/api/v1/fleet/maintenance-catalog"),
        apiClient<MaintenanceProfileRecord[]>("/api/v1/fleet/maintenance-profiles"),
      ]);
      setCatalog(catalogData);
      setProfiles(profileData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load fleet setup.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function resetProfileForm() {
    setEditingProfileId(null);
    setProfileName("");
    setProfileDescription("");
    setDraftItems([]);
    setSelectedCatalogId("");
    setSelectedInterval("10000");
    setSelectedAlertLevel("NORMAL");
  }

  function loadProfileForEdit(profile: MaintenanceProfileRecord) {
    setEditingProfileId(profile.id);
    setProfileName(profile.name);
    setProfileDescription(profile.description ?? "");
    setDraftItems(
      profile.items.map((item) => ({
        catalogItemId: item.catalogItemId,
        intervalMiles: String(item.intervalMiles),
        alertLevel: item.alertLevel,
      }))
    );
    setView("profiles");
  }

  async function handleAddCatalogItem(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !newItemName.trim()) return;

    setSaving(true);
    setNotice("");
    try {
      await apiClient("/api/v1/fleet/maintenance-catalog", {
        method: "POST",
        body: JSON.stringify({ category: newCategory, name: newItemName.trim() }),
      });
      setNewItemName("");
      setNotice("Catalog item added.");
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not add catalog item.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleCatalogItem(item: CatalogItemRecord) {
    if (!canManage) return;
    await apiClient(`/api/v1/fleet/maintenance-catalog/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    await refresh();
  }

  function addDraftItem() {
    if (!selectedCatalogId) {
      setNotice("Select a catalog service first.");
      return;
    }

    if (draftItems.some((item) => item.catalogItemId === selectedCatalogId)) {
      setNotice("That service is already in this profile.");
      return;
    }

    const miles = Number.parseInt(selectedInterval, 10);
    if (!Number.isFinite(miles) || miles < 100) {
      setNotice("Enter a valid mileage interval (minimum 100 miles).");
      return;
    }

    setDraftItems((current) => [
      ...current,
      {
        catalogItemId: selectedCatalogId,
        intervalMiles: String(miles),
        alertLevel: selectedAlertLevel,
      },
    ]);
    setNotice("");
  }

  function removeDraftItem(catalogItemId: string) {
    setDraftItems((current) => current.filter((item) => item.catalogItemId !== catalogItemId));
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;

    if (!profileName.trim()) {
      setNotice("Profile name is required.");
      return;
    }

    if (draftItems.length === 0) {
      setNotice("Add at least one service to the profile.");
      return;
    }

    const items = draftItems.map((item) => ({
      catalogItemId: item.catalogItemId,
      intervalMiles: Number.parseInt(item.intervalMiles, 10),
      alertLevel: item.alertLevel,
    }));

    setSaving(true);
    setNotice("");
    try {
      if (editingProfileId) {
        await apiClient(`/api/v1/fleet/maintenance-profiles/${editingProfileId}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: profileName.trim(),
            description: profileDescription.trim() || null,
            items,
          }),
        });
        setNotice("Profile updated.");
      } else {
        await apiClient("/api/v1/fleet/maintenance-profiles", {
          method: "POST",
          body: JSON.stringify({
            name: profileName.trim(),
            description: profileDescription.trim() || undefined,
            items,
          }),
        });
        setNotice("Profile created.");
      }

      resetProfileForm();
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  async function duplicateProfile(profile: MaintenanceProfileRecord) {
    if (!canManage) return;
    setProfileName(`${profile.name} Copy`);
    setProfileDescription(profile.description ?? "");
    setDraftItems(
      profile.items.map((item) => ({
        catalogItemId: item.catalogItemId,
        intervalMiles: String(item.intervalMiles),
        alertLevel: item.alertLevel,
      }))
    );
    setEditingProfileId(null);
    setView("profiles");
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 text-sm text-muted-foreground shadow-sm">
        Loading maintenance setup…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setView("profiles")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold",
            view === "profiles" ? "bg-navy text-white" : "border border-border bg-white text-navy"
          )}
        >
          <Layers className="h-4 w-4" />
          Profiles
        </button>
        <button
          type="button"
          onClick={() => setView("catalog")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold",
            view === "catalog" ? "bg-navy text-white" : "border border-border bg-white text-navy"
          )}
        >
          <ListChecks className="h-4 w-4" />
          Master List
        </button>
      </div>

      {view === "catalog" ? (
        <div className="space-y-6">
          {canManage && (
            <form
              onSubmit={handleAddCatalogItem}
              className="rounded-xl border border-border bg-white p-5 shadow-sm"
            >
              <h3 className="text-lg font-semibold text-navy">Add Master Service</h3>
              <div className="mt-4 grid gap-4 md:grid-cols-3">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-navy">Category</span>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full rounded-lg border border-input px-3 py-2"
                  >
                    {MAINTENANCE_CATALOG_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm md:col-span-2">
                  <span className="mb-1 block font-medium text-navy">Service name</span>
                  <input
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    className="w-full rounded-lg border border-input px-3 py-2"
                    placeholder="e.g. Engine oil replacement"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-orange-foreground disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                Add to master list
              </button>
            </form>
          )}

          <div className="rounded-xl border border-border bg-white shadow-sm">
            <div className="border-b border-border px-4 py-3">
              <h3 className="font-semibold text-navy">Master Maintenance List</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Pick from this list when building vehicle profiles.
              </p>
            </div>
            <div className="divide-y divide-border">
              {[...catalogByCategory.entries()].map(([category, items]) => (
                <div key={category} className="p-4">
                  <h4 className="text-sm font-semibold text-navy">{category}</h4>
                  <ul className="mt-3 space-y-2">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm"
                      >
                        <span className={cn(!item.isActive && "text-muted-foreground line-through")}>
                          {item.name}
                        </span>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => void toggleCatalogItem(item)}
                            className="text-xs font-medium text-navy hover:underline"
                          >
                            {item.isActive ? "Deactivate" : "Activate"}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_1.1fr]">
          <div className="rounded-xl border border-border bg-white shadow-sm">
            <div className="border-b border-border px-4 py-3">
              <h3 className="font-semibold text-navy">Saved Profiles</h3>
            </div>
            <div className="space-y-3 p-4">
              {profiles.length === 0 ? (
                <p className="text-sm text-muted-foreground">No profiles yet.</p>
              ) : (
                profiles.map((profile) => (
                  <div key={profile.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-navy">{profile.name}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {profile.itemCount} services · {profile.vehicleCount} vehicle(s)
                        </p>
                      </div>
                      {!profile.isActive && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                          Inactive
                        </span>
                      )}
                    </div>
                    {canManage && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => loadProfileForEdit(profile)}
                          className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-navy hover:bg-muted"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateProfile(profile)}
                          className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-navy hover:bg-muted"
                        >
                          Duplicate
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {canManage && (
            <form onSubmit={saveProfile} className="rounded-xl border border-border bg-white p-5 shadow-sm">
              <h3 className="text-lg font-semibold text-navy">
                {editingProfileId ? "Edit Profile" : "Create Profile"}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Pick services from the master list, set mileage intervals and alert levels.
              </p>

              <div className="mt-4 space-y-4">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-navy">Profile name</span>
                  <input
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full rounded-lg border border-input px-3 py-2"
                    placeholder="e.g. Ford Transit 2022"
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-navy">Description (optional)</span>
                  <input
                    value={profileDescription}
                    onChange={(e) => setProfileDescription(e.target.value)}
                    className="w-full rounded-lg border border-input px-3 py-2"
                  />
                </label>

                <div className="rounded-lg border border-dashed border-border p-4">
                  <p className="text-sm font-medium text-navy">Add service to profile</p>
                  <div className="mt-3 grid gap-3 md:grid-cols-3">
                    <select
                      value={selectedCatalogId}
                      onChange={(e) => setSelectedCatalogId(e.target.value)}
                      className="rounded-lg border border-input px-3 py-2 text-sm md:col-span-2"
                    >
                      <option value="">Select service…</option>
                      {activeCatalog.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.category} — {item.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={100}
                      value={selectedInterval}
                      onChange={(e) => setSelectedInterval(e.target.value)}
                      className="rounded-lg border border-input px-3 py-2 text-sm"
                      placeholder="Miles"
                    />
                    <select
                      value={selectedAlertLevel}
                      onChange={(e) =>
                        setSelectedAlertLevel(e.target.value as MaintenanceAlertLevel)
                      }
                      className="rounded-lg border border-input px-3 py-2 text-sm"
                    >
                      {ALERT_LEVELS.map((level) => (
                        <option key={level} value={level}>
                          {MAINTENANCE_ALERT_LEVEL_LABELS[level]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={addDraftItem}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-navy hover:bg-muted"
                  >
                    <Plus className="h-4 w-4" />
                    Add service
                  </button>
                </div>

                {draftItems.length > 0 && (
                  <div className="space-y-2">
                    {draftItems.map((item) => {
                      const catalogItem = activeCatalog.find(
                        (entry) => entry.id === item.catalogItemId
                      );
                      return (
                        <div
                          key={item.catalogItemId}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm"
                        >
                          <div>
                            <p className="font-medium text-navy">{catalogItem?.name ?? "Service"}</p>
                            <p className="text-xs text-muted-foreground">
                              Every {Number(item.intervalMiles).toLocaleString()} mi ·{" "}
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 font-medium",
                                  MAINTENANCE_ALERT_LEVEL_CLASSES[item.alertLevel]
                                )}
                              >
                                {MAINTENANCE_ALERT_LEVEL_LABELS[item.alertLevel]}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeDraftItem(item.catalogItemId)}
                            className="text-destructive hover:text-destructive/80"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-orange-foreground disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Saving…" : editingProfileId ? "Update profile" : "Create profile"}
                </button>
                {editingProfileId && (
                  <button
                    type="button"
                    onClick={resetProfileForm}
                    className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-navy hover:bg-muted"
                  >
                    Cancel edit
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
