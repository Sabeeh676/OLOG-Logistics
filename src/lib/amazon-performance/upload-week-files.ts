import { apiClient } from "@/lib/api/client";

type PerformanceCapture = {
  summary: string;
  itemCount?: number;
};

export function isPerformanceWeekUpload(file: File): boolean {
  const lower = file.name.toLowerCase();
  return lower.endsWith(".csv") || lower.endsWith(".xlsx") || lower.endsWith(".pdf");
}

/** Human label from Amazon’s usual weekly export names (plugin defaults). */
export function performanceUploadLabel(file: File): string {
  const lower = file.name.toLowerCase();
  if (lower.includes("overview") || lower.includes("dashboard")) return "Driver scorecard";
  if (lower.includes("feedback") || lower.includes("cdf")) return "Customer feedback";
  if (lower.includes("rts")) return "RTS";
  if (lower.includes("concession")) return "Concessions (+ DSB)";
  if (lower.includes("safety") || lower.includes("netradyne")) return "Netradyne safety";
  if (lower.includes("pod")) return "POD details";
  if (lower.endsWith(".pdf")) return "Company scorecard (PDF)";
  return "Weekly file";
}

export async function uploadPerformanceWeekFile(
  file: File,
  weekHint?: string | null
): Promise<PerformanceCapture> {
  const form = new FormData();
  form.set("file", file);
  if (weekHint?.trim()) form.set("week", weekHint.trim());
  return apiClient<PerformanceCapture>("/api/v1/amazon-performance/week-file", {
    method: "POST",
    body: form,
  });
}

export async function uploadPerformanceWeekBundle(
  files: File[],
  weekHint?: string | null
): Promise<{ saved: string[]; failed: string[] }> {
  const saved: string[] = [];
  const failed: string[] = [];
  for (const file of files) {
    if (!isPerformanceWeekUpload(file)) {
      failed.push(`${file.name}: use .csv, .xlsx, or .pdf.`);
      continue;
    }
    try {
      const capture = await uploadPerformanceWeekFile(file, weekHint);
      const label = performanceUploadLabel(file);
      saved.push(`${label}: ${capture.summary || file.name}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Import failed.";
      failed.push(`${file.name}: ${message}`);
    }
  }
  return { saved, failed };
}