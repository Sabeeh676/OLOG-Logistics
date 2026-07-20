"use client";

import { FileText, Loader2, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";

type CompanySop = {
  id: string;
  title: string;
  description: string | null;
  fileName: string;
  fileSize: number;
  downloadUrl: string;
  uploadedByName: string | null;
  createdAt: string;
};

type SopsPanelProps = {
  canManageSops: boolean;
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SopsPanel({ canManageSops }: SopsPanelProps) {
  const [sops, setSops] = useState<CompanySop[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadSops = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiClient<CompanySop[]>("/api/v1/hr/sops");
      setSops(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load SOPs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSops();
  }, [loadSops]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Choose a PDF file to upload.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      setError("SOPs must be PDF files.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const contentBase64 = await readFileAsDataUrl(file);
      await apiClient("/api/v1/hr/sops", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim() || file.name.replace(/\.pdf$/i, ""),
          description: description.trim() || undefined,
          fileName: file.name,
          contentBase64,
        }),
      });

      setTitle("");
      setDescription("");
      setFile(null);
      setMessage("SOP uploaded.");
      await loadSops();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload SOP.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(sopId: string) {
    if (!confirm("Remove this SOP from the company library?")) return;

    setRemovingId(sopId);
    setError("");
    try {
      await apiClient(`/api/v1/hr/sops/${sopId}`, { method: "DELETE" });
      setSops((current) => current.filter((sop) => sop.id !== sopId));
      setMessage("SOP removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove SOP.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-start gap-3">
          <div className="rounded-lg bg-orange/10 p-2 text-orange">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-navy">Standard Operating Procedures</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {canManageSops
                ? "Upload company SOP PDFs for employees to read. Admins and supervisors can manage this library."
                : "Read company SOPs and working rules. Contact a supervisor if something is missing."}
            </p>
          </div>
        </div>

        {message && (
          <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {message}
          </p>
        )}
        {error && (
          <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}

        {canManageSops && (
          <form
            onSubmit={handleUpload}
            className="mb-6 space-y-3 rounded-xl border border-border bg-canvas/40 p-4"
          >
            <p className="text-sm font-medium text-navy">Upload SOP (PDF)</p>
            <div>
              <label htmlFor="sop-title" className="mb-1 block text-xs font-medium text-muted-foreground">
                Title
              </label>
              <input
                id="sop-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Vehicle inspection checklist"
                className="w-full rounded-lg border border-input bg-white px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
              />
            </div>
            <div>
              <label
                htmlFor="sop-description"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Description (optional)
              </label>
              <textarea
                id="sop-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-input bg-white px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
              />
            </div>
            <div>
              <label htmlFor="sop-file" className="mb-1 block text-xs font-medium text-muted-foreground">
                PDF file
              </label>
              <input
                id="sop-file"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-navy file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={saving || !file}
              className="inline-flex items-center gap-2 rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-white hover:bg-orange/90 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {saving ? "Uploading…" : "Upload SOP"}
            </button>
          </form>
        )}

        {loading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading SOPs…
          </p>
        ) : sops.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {canManageSops
              ? "No SOPs uploaded yet. Add the first procedure PDF above."
              : "No SOPs published yet."}
          </p>
        ) : (
          <ul className="space-y-2">
            {sops.map((sop) => (
              <li
                key={sop.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-navy">{sop.title}</p>
                  {sop.description && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{sop.description}</p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {sop.fileName} · {formatBytes(sop.fileSize)}
                    {sop.uploadedByName ? ` · ${sop.uploadedByName}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={sop.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-muted"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Open PDF
                  </a>
                  {canManageSops && (
                    <button
                      type="button"
                      disabled={removingId === sop.id}
                      onClick={() => void handleRemove(sop.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                    >
                      {removingId === sop.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Remove
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
