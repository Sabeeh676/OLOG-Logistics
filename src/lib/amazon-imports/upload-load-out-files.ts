import { apiClient } from "@/lib/api/client";

export type LoadOutUploadKind = "routes" | "itineraries" | "timecard";

type LoadOutCapture = {
  summary: string;
  itemCount?: number;
};

const ENDPOINTS: Record<LoadOutUploadKind, string> = {
  routes: "/api/v1/amazon-imports/routes-file",
  itineraries: "/api/v1/amazon-imports/itineraries-file",
  timecard: "/api/v1/amazon-imports/load-out-timecard",
};

export function isLoadOutSpreadsheet(file: File): boolean {
  const name = file.name.toLowerCase();
  return name.endsWith(".xlsx") || name.endsWith(".csv");
}

/** Guess Amazon export type from the downloaded file name. */
export function detectLoadOutFileKind(file: File): LoadOutUploadKind | null {
  const name = file.name.toLowerCase();
  if (!isLoadOutSpreadsheet(file)) return null;
  if (/time\s*card|timecard|punch|clock.?in|clock.?out/i.test(name)) return "timecard";
  if (/itinerar/i.test(name)) return "itineraries";
  if (/route/i.test(name)) return "routes";
  return null;
}

export async function uploadLoadOutFile(
  kind: LoadOutUploadKind,
  file: File
): Promise<LoadOutCapture> {
  const form = new FormData();
  form.set("file", file);
  return apiClient<LoadOutCapture>(ENDPOINTS[kind], {
    method: "POST",
    body: form,
  });
}