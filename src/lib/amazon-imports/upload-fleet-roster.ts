import { apiClient } from "@/lib/api/client";

export function isAmazonFleetRosterFile(file: File): boolean {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) return true;
  if (!name.endsWith(".csv")) return false;
  return /vehicles?\s*data|vehiclesdata|amazon.*van|van\s*roster/i.test(name);
}

export function isOlogFleetTemplateCsv(file: File): boolean {
  const name = file.name.toLowerCase();
  return name.endsWith(".csv") && !isAmazonFleetRosterFile(file);
}

type FleetCapture = {
  summary: string;
  itemCount?: number;
};

export async function uploadAmazonFleetRoster(file: File): Promise<FleetCapture> {
  const form = new FormData();
  form.set("file", file);
  return apiClient<FleetCapture>("/api/v1/amazon-imports/fleet-file", {
    method: "POST",
    body: form,
  });
}