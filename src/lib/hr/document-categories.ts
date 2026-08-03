import type { EmployeeDocumentCategory } from "@/generated/prisma/client";

export const EMPLOYEE_DOCUMENT_CATEGORIES = [
  "TAX",
  "ID",
  "CONTRACT",
  "CERTIFICATION",
  "POLICY",
  "DRIVER_LICENSE_FRONT",
  "DRIVER_LICENSE_BACK",
  "SSN_CARD",
  "OTHER",
] as const satisfies readonly EmployeeDocumentCategory[];

export type EmployeeDocumentCategoryValue =
  (typeof EMPLOYEE_DOCUMENT_CATEGORIES)[number];

export const EMPLOYEE_DOCUMENT_CATEGORY_LABELS: Record<
  EmployeeDocumentCategoryValue,
  string
> = {
  TAX: "Tax",
  ID: "Photo ID",
  CONTRACT: "Contract",
  CERTIFICATION: "Certification",
  POLICY: "Policy",
  DRIVER_LICENSE_FRONT: "Driver's license (front)",
  DRIVER_LICENSE_BACK: "Driver's license (back)",
  SSN_CARD: "SSN card",
  OTHER: "Other document",
};

export function isEmployeeDocumentCategory(
  value: unknown
): value is EmployeeDocumentCategoryValue {
  return (
    typeof value === "string" &&
    (EMPLOYEE_DOCUMENT_CATEGORIES as readonly string[]).includes(value)
  );
}

export function formatEmployeeDocumentCategory(
  value: string | null | undefined
): string {
  if (!value) return EMPLOYEE_DOCUMENT_CATEGORY_LABELS.OTHER;
  if (isEmployeeDocumentCategory(value)) {
    return EMPLOYEE_DOCUMENT_CATEGORY_LABELS[value];
  }
  return value;
}
