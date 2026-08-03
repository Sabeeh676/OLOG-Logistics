"use client";

import { CheckCircle2, FileText, Loader2, Upload } from "lucide-react";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";

type OnboardingItem = {
  id: string;
  status: string;
  requirement: {
    id: string;
    title: string;
    description: string | null;
    requiresUpload: boolean;
    requiresSignature: boolean;
    documentCategory: string | null;
  };
  document: { id: string; title: string; downloadUrl: string } | null;
};

type OnboardingPayload = {
  employeeId: string;
  onboardingStatus: string;
  onboardingCompletedAt: string | null;
  items: OnboardingItem[];
};

type MyOnboardingModuleProps = {
  initialData: OnboardingPayload;
  employeeName: string;
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

function formatStatus(status: string) {
  return status.replace(/_/g, " ");
}

export function MyOnboardingModule({
  initialData,
  employeeName,
}: MyOnboardingModuleProps) {
  const [data, setData] = useState(initialData);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [signatures, setSignatures] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    const next = await apiClient<OnboardingPayload>("/api/v1/hr/onboarding/me");
    setData(next);
  }, []);

  async function uploadForItem(item: OnboardingItem, file: File) {
    setBusyItemId(item.id);
    setError("");
    try {
      const contentBase64 = await readFileAsDataUrl(file);
      const category =
        item.requirement.documentCategory &&
        [
          "TAX",
          "ID",
          "CONTRACT",
          "CERTIFICATION",
          "POLICY",
          "DRIVER_LICENSE_FRONT",
          "DRIVER_LICENSE_BACK",
          "SSN_CARD",
          "OTHER",
        ].includes(item.requirement.documentCategory)
          ? item.requirement.documentCategory
          : "OTHER";

      const doc = await apiClient<{ id: string }>(
        `/api/v1/hr/employees/${data.employeeId}/documents`,
        {
          method: "POST",
          body: JSON.stringify({
            title: item.requirement.title,
            category,
            fileName: file.name,
            contentBase64,
            onboardingItemId: item.id,
          }),
        }
      );

      if (item.requirement.requiresSignature) {
        setMessage("Document uploaded. Add your signature to finish this step.");
      } else {
        await apiClient(`/api/v1/hr/onboarding/me/items/${item.id}/complete`, {
          method: "POST",
          body: JSON.stringify({ documentId: doc.id }),
        });
        setMessage("Step completed.");
      }

      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusyItemId(null);
    }
  }

  async function completeSignature(item: OnboardingItem) {
    const signatureText = signatures[item.id]?.trim();
    if (!signatureText) {
      setError("Type your full legal name to acknowledge.");
      return;
    }

    setBusyItemId(item.id);
    setError("");
    try {
      await apiClient(`/api/v1/hr/onboarding/me/items/${item.id}/complete`, {
        method: "POST",
        body: JSON.stringify({
          signatureName: employeeName,
          signatureText,
          documentId: item.document?.id,
        }),
      });
      setMessage("Step completed.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete step.");
    } finally {
      setBusyItemId(null);
    }
  }

  const allDone =
    data.onboardingStatus === "COMPLETE" || data.onboardingStatus === "WAIVED";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">My Onboarding</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Complete required documents and acknowledgments before your first shift.
        </p>
      </div>

      <div
        className={cn(
          "rounded-xl border px-4 py-3 text-sm",
          allDone
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : "border-amber-200 bg-amber-50 text-amber-900"
        )}
      >
        Status: <strong>{formatStatus(data.onboardingStatus)}</strong>
        {data.onboardingCompletedAt && (
          <span className="ml-2 text-xs opacity-80">
            Finished {new Date(data.onboardingCompletedAt).toLocaleDateString()}
          </span>
        )}
      </div>

      {message && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>
      )}
      {error && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      )}

      <div className="space-y-4">
        {data.items.map((item) => {
          const done = item.status === "COMPLETED" || item.status === "WAIVED";
          const busy = busyItemId === item.id;

          return (
            <div
              key={item.id}
              className="rounded-xl border border-border bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-navy">{item.requirement.title}</h2>
                  {item.requirement.description && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {item.requirement.description}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {formatStatus(item.status)}
                  </p>
                </div>
                {done && <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />}
              </div>

              {item.document && (
                <a
                  href={item.document.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1 text-sm text-orange hover:underline"
                >
                  <FileText className="h-4 w-4" />
                  View uploaded file
                </a>
              )}

              {!done && (
                <div className="mt-4 space-y-3 border-t border-border pt-4">
                  {item.requirement.requiresUpload && !item.document && (
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-navy px-3 py-2 text-sm font-medium text-white hover:bg-navy/90">
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      Upload document
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        className="hidden"
                        disabled={busy}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (file) void uploadForItem(item, file);
                        }}
                      />
                    </label>
                  )}

                  {item.requirement.requiresSignature && (
                    <div className="space-y-2">
                      <label className="block text-sm font-medium text-navy">
                        Type your full legal name to sign
                      </label>
                      <input
                        value={signatures[item.id] ?? ""}
                        onChange={(e) =>
                          setSignatures((current) => ({
                            ...current,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder={employeeName}
                        className="w-full max-w-md rounded-lg border border-border px-3 py-2 text-sm"
                      />
                      <button
                        type="button"
                        disabled={
                          busy ||
                          (item.requirement.requiresUpload && !item.document)
                        }
                        onClick={() => completeSignature(item)}
                        className="rounded-lg bg-orange px-3 py-2 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-50"
                      >
                        {busy ? "Saving…" : "Acknowledge & sign"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
