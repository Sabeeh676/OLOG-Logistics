"use client";

import { FileText, Loader2, Upload } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  formatEmployeeDocumentCategory,
  type EmployeeDocumentCategoryValue,
} from "@/lib/hr/document-categories";

type VaultDocument = {
  id: string;
  title: string;
  category: string;
  fileSize: number;
  downloadUrl: string;
  createdAt: string;
};

type DriverLicenseUploadsProps = {
  employeeId: string;
  /** When set, stored on the document as expiresAt (YYYY-MM-DD). */
  licenseExpiration?: string;
  compact?: boolean;
};

const LICENSE_SIDES: Array<{
  category: EmployeeDocumentCategoryValue;
  title: string;
  hint: string;
}> = [
  {
    category: "DRIVER_LICENSE_FRONT",
    title: "Driver's license (front)",
    hint: "Clear photo of the front of the license",
  },
  {
    category: "DRIVER_LICENSE_BACK",
    title: "Driver's license (back)",
    hint: "Clear photo of the back of the license",
  },
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

function latestForCategory(
  documents: VaultDocument[],
  category: EmployeeDocumentCategoryValue
): VaultDocument | null {
  const matches = documents
    .filter((doc) => doc.category === category)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  return matches[0] ?? null;
}

export function DriverLicenseUploads({
  employeeId,
  licenseExpiration,
  compact = false,
}: DriverLicenseUploadsProps) {
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingSide, setUploadingSide] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const docs = await apiClient<VaultDocument[]>(
        `/api/v1/hr/employees/${employeeId}/documents`
      );
      setDocuments(docs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load documents.");
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function uploadSide(
    side: (typeof LICENSE_SIDES)[number],
    file: File | null
  ) {
    if (!file) return;

    setUploadingSide(side.category);
    setError("");
    setNotice("");
    try {
      const contentBase64 = await readFileAsDataUrl(file);
      await apiClient(`/api/v1/hr/employees/${employeeId}/documents`, {
        method: "POST",
        body: JSON.stringify({
          title: side.title,
          category: side.category,
          fileName: file.name,
          contentBase64,
          expiresAt: licenseExpiration || undefined,
        }),
      });
      setNotice(`${side.title} uploaded.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingSide(null);
    }
  }

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      {!compact ? (
        <div>
          <h4 className="text-sm font-semibold text-navy">
            Driver&apos;s license images
          </h4>
          <p className="mt-1 text-xs text-muted-foreground">
            Upload front and back. Files are stored in the employee document vault.
          </p>
        </div>
      ) : null}

      {loading ? (
        <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading license uploads…
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {LICENSE_SIDES.map((side) => {
            const existing = latestForCategory(documents, side.category);
            const busy = uploadingSide === side.category;
            return (
              <div
                key={side.category}
                className="rounded-lg border border-border bg-white px-3 py-3"
              >
                <p className="text-sm font-medium text-navy">{side.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{side.hint}</p>
                {existing ? (
                  <a
                    href={existing.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-orange hover:underline"
                  >
                    <FileText className="h-3 w-3" />
                    View current ({formatEmployeeDocumentCategory(existing.category)})
                  </a>
                ) : (
                  <p className="mt-2 text-xs text-amber-700">Not uploaded yet</p>
                )}
                <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-navy hover:bg-muted">
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {busy ? "Uploading…" : existing ? "Replace" : "Upload"}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    disabled={busy}
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      event.target.value = "";
                      void uploadSide(side, file);
                    }}
                  />
                </label>
              </div>
            );
          })}
        </div>
      )}

      {notice ? (
        <p className="text-xs text-emerald-700">{notice}</p>
      ) : null}
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : null}
    </div>
  );
}
