"use client";

import { useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { TaskRecord } from "@/lib/tasks/types";
import { SignaturePad } from "@/components/tasks/signature-pad";

type TaskCompleteDialogProps = {
  task: TaskRecord;
  open: boolean;
  onClose: () => void;
  onCompleted: (task: TaskRecord) => void;
};

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read image."));
    reader.readAsDataURL(file);
  });
}

export function TaskCompleteDialog({
  task,
  open,
  onClose,
  onCompleted,
}: TaskCompleteDialogProps) {
  const [notes, setNotes] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    const next: string[] = [];
    for (const file of Array.from(files).slice(0, 5 - photos.length)) {
      if (!file.type.startsWith("image/")) continue;
      next.push(await fileToDataUrl(file));
    }
    setPhotos((current) => [...current, ...next].slice(0, 5));
  };

  const submit = async () => {
    setSubmitting(true);
    setError("");
    try {
      const data = await apiClient<{ task: TaskRecord; message: string }>(
        `/api/v1/tasks/${task.id}/complete`,
        {
          method: "POST",
          body: JSON.stringify({
            completionNotes: notes.trim() || undefined,
            signatureDataUrl: signature ?? undefined,
            photos: photos.length > 0 ? photos : undefined,
          }),
        }
      );
      onCompleted(data.task);
      onClose();
      setNotes("");
      setSignature(null);
      setPhotos([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to complete task.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <h3 className="text-lg font-semibold text-navy">Complete task</h3>
        <p className="mt-1 text-sm text-muted-foreground">{task.title}</p>

        <div className="mt-4 space-y-4">
          <label className="block text-sm">
            <span className="font-medium text-navy">Completion notes</span>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              placeholder="What was done, issues found, etc."
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </label>

          <div>
            <p className="mb-2 text-sm font-medium text-navy">Photos (optional)</p>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(event) => void addPhotos(event.target.files)}
              className="block w-full text-sm"
            />
            {photos.length > 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {photos.length} photo(s) attached
              </p>
            ) : null}
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-navy">Signature (optional)</p>
            <SignaturePad onChange={setSignature} />
          </div>
        </div>

        {error ? (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={() => void submit()}
            disabled={submitting}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting ? "Submitting…" : "Submit completion"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-navy"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
