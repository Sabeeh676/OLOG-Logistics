"use client";

import { Plug, Plus, RefreshCw, Send, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  WEBHOOK_EVENT_LABELS,
  WEBHOOK_EVENTS,
  type WebhookDeliveryRecord,
  type WebhookEndpointRecord,
  type WebhookEventType,
} from "@/lib/webhooks/types";
import { cn } from "@/lib/utils";

type WebhooksSettingsPanelProps = {
  initialEndpoints: WebhookEndpointRecord[];
};

const EMPTY_FORM = {
  name: "",
  url: "",
  events: [...WEBHOOK_EVENTS] as WebhookEventType[],
};

export function WebhooksSettingsPanel({
  initialEndpoints,
}: WebhooksSettingsPanelProps) {
  const [endpoints, setEndpoints] = useState(initialEndpoints);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDeliveryRecord[]>([]);
  const [loadingDeliveries, setLoadingDeliveries] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  const refreshEndpoints = useCallback(async () => {
    const data = await apiClient<WebhookEndpointRecord[]>("/api/v1/webhooks");
    setEndpoints(data);
  }, []);

  const refreshDeliveries = useCallback(async () => {
    setLoadingDeliveries(true);
    try {
      const data = await apiClient<WebhookDeliveryRecord[]>(
        "/api/v1/webhooks/deliveries?limit=20"
      );
      setDeliveries(data);
    } finally {
      setLoadingDeliveries(false);
    }
  }, []);

  function toggleEvent(event: WebhookEventType) {
    setForm((current) => ({
      ...current,
      events: current.events.includes(event)
        ? current.events.filter((value) => value !== event)
        : [...current.events, event],
    }));
  }

  async function createEndpoint(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    setRevealedSecret(null);

    try {
      const data = await apiClient<{
        endpoint: WebhookEndpointRecord;
        secret: string;
        message: string;
      }>("/api/v1/webhooks", {
        method: "POST",
        body: JSON.stringify(form),
      });

      setForm(EMPTY_FORM);
      setRevealedSecret(data.secret);
      setMessage(data.message);
      await refreshEndpoints();
      await refreshDeliveries();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create webhook.");
    } finally {
      setSaving(false);
    }
  }

  async function removeEndpoint(id: string, name: string) {
    if (!window.confirm(`Remove webhook "${name}"?`)) return;

    setError("");
    setMessage("");

    try {
      await apiClient(`/api/v1/webhooks/${id}`, { method: "DELETE" });
      setMessage("Webhook endpoint removed.");
      await refreshEndpoints();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove webhook.");
    }
  }

  async function toggleEndpoint(endpoint: WebhookEndpointRecord) {
    setError("");
    setMessage("");

    try {
      await apiClient(`/api/v1/webhooks/${endpoint.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !endpoint.isActive }),
      });
      await refreshEndpoints();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update webhook.");
    }
  }

  async function testEndpoint(id: string) {
    setTestingId(id);
    setError("");
    setMessage("");

    try {
      const data = await apiClient<{ success: boolean; message: string }>(
        `/api/v1/webhooks/${id}/test`,
        { method: "POST" }
      );
      setMessage(data.message);
      await refreshDeliveries();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test webhook failed.");
    } finally {
      setTestingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="max-w-4xl rounded-2xl border border-border bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-start gap-3">
          <div className="rounded-lg bg-orange/10 p-2 text-orange">
            <Plug className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-navy">Outbound webhooks</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              POST JSON events to your payroll, HR, or automation systems when key
              workforce actions occur. Verify requests with the{" "}
              <code className="rounded bg-slate-100 px-1">X-OLOG-Signature</code>{" "}
              HMAC header.
            </p>
          </div>
        </div>

        <form onSubmit={createEndpoint} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm">
              <span className="font-medium text-navy">Name</span>
              <input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="Payroll integration"
                className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1.5 text-sm">
              <span className="font-medium text-navy">Endpoint URL</span>
              <input
                type="url"
                value={form.url}
                onChange={(event) => setForm({ ...form, url: event.target.value })}
                placeholder="https://example.com/webhooks/olog"
                className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
            </label>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-navy">Events</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {WEBHOOK_EVENTS.map((event) => (
                <label
                  key={event}
                  className="flex items-center gap-2 rounded-lg border border-border bg-canvas/40 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={form.events.includes(event)}
                    onChange={() => toggleEvent(event)}
                    className="h-4 w-4 rounded border-border text-orange focus:ring-orange"
                  />
                  <span>{WEBHOOK_EVENT_LABELS[event]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-white hover:bg-orange/90 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {saving ? "Creating…" : "Add webhook"}
          </button>
        </form>

        {revealedSecret ? (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <p className="font-medium">Signing secret (copy now)</p>
            <code className="mt-2 block break-all rounded bg-white px-2 py-1 text-xs">
              {revealedSecret}
            </code>
          </div>
        ) : null}

        {error ? (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        ) : null}
        {message ? (
          <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {message}
          </p>
        ) : null}
      </div>

      <div className="max-w-4xl overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="border-b border-border px-5 py-4">
          <h3 className="font-semibold text-navy">Configured endpoints</h3>
        </div>
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3 font-medium">Name</th>
              <th className="px-5 py-3 font-medium">URL</th>
              <th className="px-5 py-3 font-medium">Events</th>
              <th className="px-5 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {endpoints.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-muted-foreground">
                  No webhooks configured yet.
                </td>
              </tr>
            ) : (
              endpoints.map((endpoint) => (
                <tr key={endpoint.id} className={cn(!endpoint.isActive && "opacity-60")}>
                  <td className="px-5 py-3">
                    <p className="font-medium text-navy">{endpoint.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {endpoint.secretPreview}
                    </p>
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">{endpoint.url}</td>
                  <td className="px-5 py-3 text-muted-foreground">
                    {endpoint.events.map((event) => WEBHOOK_EVENT_LABELS[event]).join(", ")}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void testEndpoint(endpoint.id)}
                        disabled={testingId === endpoint.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {testingId === endpoint.id ? "Testing…" : "Test"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleEndpoint(endpoint)}
                        className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50"
                      >
                        {endpoint.isActive ? "Disable" : "Enable"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeEndpoint(endpoint.id, endpoint.name)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="max-w-4xl overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="font-semibold text-navy">Recent deliveries</h3>
            <p className="text-xs text-muted-foreground">
              Last 20 webhook POST attempts for this company.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshDeliveries()}
            disabled={loadingDeliveries}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loadingDeliveries && "animate-spin")} />
            Refresh
          </button>
        </div>
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3 font-medium">Time</th>
              <th className="px-5 py-3 font-medium">Event</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {deliveries.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-muted-foreground">
                  No deliveries yet.
                </td>
              </tr>
            ) : (
              deliveries.map((delivery) => (
                <tr key={delivery.id}>
                  <td className="px-5 py-3 text-muted-foreground">
                    {new Date(delivery.createdAt).toLocaleString()}
                  </td>
                  <td className="px-5 py-3">{delivery.event}</td>
                  <td className="px-5 py-3">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                        delivery.success
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-red-50 text-red-700"
                      )}
                    >
                      {delivery.statusCode ?? "ERR"}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs text-muted-foreground">
                    {delivery.errorMessage ?? `${delivery.durationMs ?? 0}ms`}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
