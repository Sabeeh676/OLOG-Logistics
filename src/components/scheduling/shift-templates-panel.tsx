"use client";

import { LayoutTemplate, Plus, Trash2, Zap } from "lucide-react";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { ShiftTemplateRecord } from "@/lib/shift-templates/types";
import type { AssignableShiftEmployee } from "@/lib/shifts/types";

type ShiftTemplatesPanelProps = {
  initialTemplates: ShiftTemplateRecord[];
  locations: { id: string; name: string }[];
  employees: AssignableShiftEmployee[];
  weekAnchor: string;
  onShiftCreated?: () => void;
};

const EMPTY_FORM = {
  name: "",
  locationId: "",
  startTime: "09:00",
  endTime: "17:00",
  breakMinutes: "30",
  notes: "",
};

export function ShiftTemplatesPanel({
  initialTemplates,
  locations,
  employees,
  weekAnchor,
  onShiftCreated,
}: ShiftTemplatesPanelProps) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [form, setForm] = useState(EMPTY_FORM);
  const [applyDate, setApplyDate] = useState(weekAnchor.slice(0, 10));
  const [applyEmployeeId, setApplyEmployeeId] = useState("");
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const data = await apiClient<ShiftTemplateRecord[]>("/api/v1/shift-templates");
    setTemplates(data);
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      await apiClient("/api/v1/shift-templates", {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          locationId: form.locationId || null,
          startTime: form.startTime,
          endTime: form.endTime,
          breakMinutes: Number(form.breakMinutes) || 0,
          notes: form.notes || undefined,
        }),
      });
      setForm(EMPTY_FORM);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create template.");
    } finally {
      setSaving(false);
    }
  }

  async function applyTemplate(templateId: string) {
    setApplyingId(templateId);
    setError("");

    try {
      await apiClient(`/api/v1/shift-templates/${templateId}/apply`, {
        method: "POST",
        body: JSON.stringify({
          date: applyDate,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          assignedEmployeeId: applyEmployeeId || null,
          isOpen: !applyEmployeeId,
        }),
      });
      onShiftCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply template.");
    } finally {
      setApplyingId(null);
    }
  }

  async function removeTemplate(id: string) {
    if (!window.confirm("Delete this shift template?")) return;
    await apiClient(`/api/v1/shift-templates/${id}`, { method: "DELETE" });
    await refresh();
  }

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <LayoutTemplate className="h-5 w-5 text-orange" />
        <h3 className="text-lg font-semibold text-navy">Shift templates</h3>
        <span className="text-xs text-muted-foreground">(Deputy-style quick shifts)</span>
      </div>

      <form onSubmit={handleCreate} className="mb-4 grid gap-3 md:grid-cols-6">
        <input
          required
          placeholder="Template name"
          value={form.name}
          onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))}
          className="rounded-lg border border-border px-3 py-2 text-sm md:col-span-2"
        />
        <select
          value={form.locationId}
          onChange={(e) => setForm((c) => ({ ...c, locationId: e.target.value }))}
          className="rounded-lg border border-border px-3 py-2 text-sm"
        >
          <option value="">Location</option>
          {locations.map((loc) => (
            <option key={loc.id} value={loc.id}>
              {loc.name}
            </option>
          ))}
        </select>
        <input
          type="time"
          required
          value={form.startTime}
          onChange={(e) => setForm((c) => ({ ...c, startTime: e.target.value }))}
          className="rounded-lg border border-border px-3 py-2 text-sm"
        />
        <input
          type="time"
          required
          value={form.endTime}
          onChange={(e) => setForm((c) => ({ ...c, endTime: e.target.value }))}
          className="rounded-lg border border-border px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-2 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" />
          Add
        </button>
      </form>

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg bg-canvas p-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-navy">Apply on date</label>
          <input
            type="date"
            value={applyDate}
            onChange={(e) => setApplyDate(e.target.value)}
            className="rounded-lg border border-border px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-navy">Assign to</label>
          <select
            value={applyEmployeeId}
            onChange={(e) => setApplyEmployeeId(e.target.value)}
            className="rounded-lg border border-border px-3 py-2 text-sm"
          >
            <option value="">Open shift</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <p className="mb-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {templates.length === 0 ? (
        <p className="text-sm text-muted-foreground">No templates yet.</p>
      ) : (
        <ul className="space-y-2">
          {templates.map((template) => (
            <li
              key={template.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
            >
              <div>
                <p className="font-medium text-navy">{template.name}</p>
                <p className="text-xs text-muted-foreground">
                  {template.startTime}–{template.endTime}
                  {template.locationName ? ` · ${template.locationName}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={applyingId === template.id}
                  onClick={() => void applyTemplate(template.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-orange px-3 py-1.5 text-xs font-semibold text-orange-foreground"
                >
                  <Zap className="h-3.5 w-3.5" />
                  {applyingId === template.id ? "Applying…" : "Apply"}
                </button>
                <button
                  type="button"
                  onClick={() => void removeTemplate(template.id)}
                  className="rounded-lg p-1.5 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
