"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { pingOlogExtension, syncAllAmazon } from "@/lib/extension/load-out-sync-client";

export function AmazonPluginSync({
  title = "Amazon sync",
  hint = "Pull fleet, performance, routes, Load Out, DVIC, meals, and reports through the Chrome plugin.",
  buttonLabel = "Sync all from Amazon",
}: {
  title?: string;
  hint?: string;
  buttonLabel?: string;
}) {
  const router = useRouter();
  const [extensionReady, setExtensionReady] = useState<boolean | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void pingOlogExtension().then(setExtensionReady);
  }, []);

  async function runFullSync() {
    setSyncing(true);
    setError("");
    setMessage("Amazon sync started. This can take several minutes…");
    const ready = extensionReady ?? (await pingOlogExtension());
    setExtensionReady(ready);
    if (!ready) {
      setSyncing(false);
      setMessage("");
      setError("Load the OLOG Amazon plugin in Chrome, sign in, and keep Amazon open.");
      return;
    }
    const result = await syncAllAmazon();
    setSyncing(false);
    if (!result.ok) {
      setMessage("");
      setError(result.error || "Amazon sync did not finish.");
      return;
    }
    setMessage("Amazon sync finished. Refreshing screens…");
    router.refresh();
  }

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-navy">{title}</p>
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={() => void runFullSync()}
          className="rounded-lg bg-navy px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {syncing ? "Syncing…" : buttonLabel}
        </button>
      </div>
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      {message ? <p className="mt-3 text-sm text-emerald-800">{message}</p> : null}
    </div>
  );
}