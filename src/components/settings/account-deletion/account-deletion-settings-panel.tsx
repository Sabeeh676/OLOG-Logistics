"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SettingsPageHeader } from "@/components/settings/shell/settings-ui";
import type { AccountDeletionRequestView } from "@/lib/account-deletion/types";
import { cn } from "@/lib/utils";

function formatRequestedAt(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AccountDeletionSettingsPanel({
  initialRequests,
}: {
  initialRequests: AccountDeletionRequestView[];
}) {
  const router = useRouter();
  const [requests, setRequests] = useState(initialRequests);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function completeRequest(id: string) {
    setCompletingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/v1/account-deletion-requests/${id}/complete`, {
        method: "POST",
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Could not complete this request.");
      }
      setRequests((prev) => prev.filter((row) => row.id !== id));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete this request.");
    } finally {
      setCompletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Account deletion requests"
        description="Review mobile account deletion requests. Completing a request disables access without deleting operational history."
      />

      <section className="rounded-xl border border-border bg-white shadow-sm">
        {requests.length === 0 ? (
          <p className="px-6 py-16 text-center text-sm text-muted-foreground">
            No account deletion requests.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {requests.map((row) => (
              <div
                key={row.id}
                className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-navy">{row.displayName}</p>
                  <p className="text-sm text-muted-foreground">{row.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Requested {formatRequestedAt(row.requestedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={completingId === row.id}
                  onClick={() => completeRequest(row.id)}
                  className={cn(
                    "shrink-0 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white",
                    "hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
                  )}
                >
                  {completingId === row.id ? "Completing…" : "Complete request"}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}