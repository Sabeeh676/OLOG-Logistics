import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";
import { getTenantSettings } from "@/lib/tenant-settings/service";
import type {
  EmployeeDocumentCategory,
  OnboardingItemStatus,
  OnboardingStatus,
} from "@/generated/prisma/client";

export type OnboardingRequirementRecord = {
  id: string;
  tenantId: string;
  title: string;
  description: string | null;
  sortOrder: number;
  requiresUpload: boolean;
  requiresSignature: boolean;
  documentCategory: EmployeeDocumentCategory | null;
  isRequired: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type OnboardingItemRecord = {
  id: string;
  tenantId: string;
  employeeId: string;
  requirementId: string;
  status: OnboardingItemStatus;
  signatureName: string | null;
  signatureText: string | null;
  signedAt: string | null;
  documentId: string | null;
  completedAt: string | null;
  waivedAt: string | null;
  waiveNote: string | null;
  requirement: OnboardingRequirementRecord;
  document: {
    id: string;
    title: string;
    downloadUrl: string;
  } | null;
};

export type EmployeeOnboardingSummary = {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  onboardingStatus: OnboardingStatus;
  onboardingCompletedAt: string | null;
  completedCount: number;
  requiredCount: number;
};

const DEFAULT_REQUIREMENTS: Array<{
  title: string;
  description: string;
  sortOrder: number;
  requiresUpload: boolean;
  requiresSignature: boolean;
  documentCategory: EmployeeDocumentCategory;
  isRequired: boolean;
}> = [
  {
    title: "Other document",
    description: "Upload any other required onboarding document.",
    sortOrder: 10,
    requiresUpload: true,
    requiresSignature: false,
    documentCategory: "OTHER",
    isRequired: true,
  },
  {
    title: "Government-issued photo ID",
    description: "Driver license, passport, or state ID for I-9 verification.",
    sortOrder: 20,
    requiresUpload: true,
    requiresSignature: false,
    documentCategory: "ID",
    isRequired: true,
  },
  {
    title: "Driver's license (front)",
    description: "Upload a clear photo or scan of the front of the driver's license.",
    sortOrder: 22,
    requiresUpload: true,
    requiresSignature: false,
    documentCategory: "DRIVER_LICENSE_FRONT",
    isRequired: true,
  },
  {
    title: "Driver's license (back)",
    description: "Upload a clear photo or scan of the back of the driver's license.",
    sortOrder: 24,
    requiresUpload: true,
    requiresSignature: false,
    documentCategory: "DRIVER_LICENSE_BACK",
    isRequired: true,
  },
  {
    title: "SSN card",
    description: "Upload a clear photo or scan of your Social Security card.",
    sortOrder: 25,
    requiresUpload: true,
    requiresSignature: false,
    documentCategory: "SSN_CARD",
    isRequired: true,
  },
  {
    title: "Employee handbook acknowledgment",
    description: "Type your full legal name to acknowledge company policies.",
    sortOrder: 30,
    requiresUpload: false,
    requiresSignature: true,
    documentCategory: "POLICY",
    isRequired: true,
  },
];

const SSN_CARD_REQUIREMENT = DEFAULT_REQUIREMENTS.find(
  (req) => req.documentCategory === "SSN_CARD"
)!;

const OTHER_DOCUMENT_REQUIREMENT = DEFAULT_REQUIREMENTS.find(
  (req) => req.title === "Other document"
)!;

function isLegacyW4Title(title: string): boolean {
  const normalized = title.trim().toLowerCase();
  return (
    normalized.includes("w-4") ||
    normalized.includes("w4") ||
    normalized === "tax withholding form" ||
    normalized.includes("tax withholding")
  );
}

function serializeRequirement(row: {
  id: string;
  tenantId: string;
  title: string;
  description: string | null;
  sortOrder: number;
  requiresUpload: boolean;
  requiresSignature: boolean;
  documentCategory: EmployeeDocumentCategory | null;
  isRequired: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): OnboardingRequirementRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    title: row.title,
    description: row.description,
    sortOrder: row.sortOrder,
    requiresUpload: row.requiresUpload,
    requiresSignature: row.requiresSignature,
    documentCategory: row.documentCategory,
    isRequired: row.isRequired,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeItem(row: {
  id: string;
  tenantId: string;
  employeeId: string;
  requirementId: string;
  status: OnboardingItemStatus;
  signatureName: string | null;
  signatureText: string | null;
  signedAt: Date | null;
  documentId: string | null;
  completedAt: Date | null;
  waivedAt: Date | null;
  waiveNote: string | null;
  requirement: Parameters<typeof serializeRequirement>[0];
  document: { id: string; title: string } | null;
}): OnboardingItemRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    employeeId: row.employeeId,
    requirementId: row.requirementId,
    status: row.status,
    signatureName: row.signatureName,
    signatureText: row.signatureText,
    signedAt: row.signedAt?.toISOString() ?? null,
    documentId: row.documentId,
    completedAt: row.completedAt?.toISOString() ?? null,
    waivedAt: row.waivedAt?.toISOString() ?? null,
    waiveNote: row.waiveNote,
    requirement: serializeRequirement(row.requirement),
    document: row.document
      ? {
          id: row.document.id,
          title: row.document.title,
          downloadUrl: `/api/v1/hr/documents/${row.document.id}/file`,
        }
      : null,
  };
}

export async function ensureDefaultOnboardingRequirements(
  tenantId: string
): Promise<OnboardingRequirementRecord[]> {
  const { ensureHrDocumentsSchema } = await import(
    "@/lib/db/ensure-hr-documents-schema"
  );
  await ensureHrDocumentsSchema();

  const count = await prisma.onboardingRequirement.count({ where: { tenantId } });

  if (count === 0) {
    await prisma.onboardingRequirement.createMany({
      data: DEFAULT_REQUIREMENTS.map((req) =>
        withTenant(tenantId, {
          title: req.title,
          description: req.description,
          sortOrder: req.sortOrder,
          requiresUpload: req.requiresUpload,
          requiresSignature: req.requiresSignature,
          documentCategory: req.documentCategory,
          isRequired: req.isRequired,
        })
      ),
    });
    return listOnboardingRequirements(tenantId);
  }

  // Existing tenants: rename legacy W-4 steps and add SSN card if missing.
  const existing = await prisma.onboardingRequirement.findMany({
    where: { tenantId },
    select: {
      id: true,
      title: true,
      documentCategory: true,
      isActive: true,
    },
  });

  let changed = false;

  for (const req of existing) {
    if (!isLegacyW4Title(req.title)) {
      continue;
    }

    await prisma.onboardingRequirement.update({
      where: { id: req.id },
      data: {
        title: OTHER_DOCUMENT_REQUIREMENT.title,
        description: OTHER_DOCUMENT_REQUIREMENT.description,
        documentCategory: OTHER_DOCUMENT_REQUIREMENT.documentCategory,
        requiresUpload: true,
        sortOrder: OTHER_DOCUMENT_REQUIREMENT.sortOrder,
      },
    });
    changed = true;
  }

  const hasSsnCard = existing.some(
    (req) =>
      req.documentCategory === "SSN_CARD" ||
      req.title.trim().toLowerCase().includes("ssn") ||
      req.title.trim().toLowerCase().includes("social security")
  );

  if (!hasSsnCard) {
    await prisma.onboardingRequirement.create({
      data: withTenant(tenantId, {
        title: SSN_CARD_REQUIREMENT.title,
        description: SSN_CARD_REQUIREMENT.description,
        sortOrder: SSN_CARD_REQUIREMENT.sortOrder,
        requiresUpload: SSN_CARD_REQUIREMENT.requiresUpload,
        requiresSignature: SSN_CARD_REQUIREMENT.requiresSignature,
        documentCategory: SSN_CARD_REQUIREMENT.documentCategory,
        isRequired: SSN_CARD_REQUIREMENT.isRequired,
      }),
    });
    changed = true;
  }

  if (changed) {
    await syncAllEmployeesOnboardingItems(tenantId);
  }

  return listOnboardingRequirements(tenantId);
}

export async function listOnboardingRequirements(
  tenantId: string,
  activeOnly = true
): Promise<OnboardingRequirementRecord[]> {
  const rows = await prisma.onboardingRequirement.findMany({
    where: {
      tenantId,
      ...(activeOnly ? { isActive: true } : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return rows.map(serializeRequirement);
}

export async function createOnboardingRequirement(
  tenantId: string,
  input: {
    title: string;
    description?: string;
    sortOrder?: number;
    requiresUpload?: boolean;
    requiresSignature?: boolean;
    documentCategory?: EmployeeDocumentCategory;
    isRequired?: boolean;
  }
): Promise<OnboardingRequirementRecord> {
  if (!input.requiresUpload && !input.requiresSignature) {
    throw new ApiError(
      400,
      "Each requirement must need an upload, a signature, or both."
    );
  }

  const created = await prisma.onboardingRequirement.create({
    data: withTenant(tenantId, {
      title: input.title,
      description: input.description,
      sortOrder: input.sortOrder ?? 100,
      requiresUpload: input.requiresUpload ?? false,
      requiresSignature: input.requiresSignature ?? false,
      documentCategory: input.documentCategory,
      isRequired: input.isRequired ?? true,
    }),
  });

  await syncAllEmployeesOnboardingItems(tenantId);
  return serializeRequirement(created);
}

export async function updateOnboardingRequirement(
  tenantId: string,
  requirementId: string,
  input: Partial<{
    title: string;
    description: string;
    sortOrder: number;
    requiresUpload: boolean;
    requiresSignature: boolean;
    documentCategory: EmployeeDocumentCategory;
    isRequired: boolean;
    isActive: boolean;
  }>
): Promise<OnboardingRequirementRecord> {
  const existing = await prisma.onboardingRequirement.findFirst({
    where: { id: requirementId, tenantId },
  });

  if (!existing) {
    throw new ApiError(404, "Onboarding requirement not found.");
  }

  const updated = await prisma.onboardingRequirement.update({
    where: { id: requirementId },
    data: input,
  });

  if (input.isActive === true) {
    await syncAllEmployeesOnboardingItems(tenantId);
  }

  return serializeRequirement(updated);
}

export async function syncEmployeeOnboardingItems(
  tenantId: string,
  employeeId: string
): Promise<void> {
  const requirements = await prisma.onboardingRequirement.findMany({
    where: { tenantId, isActive: true },
    select: { id: true },
  });

  if (requirements.length === 0) return;

  await prisma.employeeOnboardingItem.createMany({
    data: requirements.map((req) =>
      withTenant(tenantId, {
        employeeId,
        requirementId: req.id,
      })
    ),
    skipDuplicates: true,
  });

  await refreshEmployeeOnboardingStatus(tenantId, employeeId);
}

export async function syncAllEmployeesOnboardingItems(
  tenantId: string
): Promise<void> {
  const [employees, requirements] = await Promise.all([
    prisma.employee.findMany({
      where: { tenantId, isActive: true },
      select: { id: true },
    }),
    prisma.onboardingRequirement.findMany({
      where: { tenantId, isActive: true },
      select: { id: true },
    }),
  ]);

  if (requirements.length === 0 || employees.length === 0) return;

  const data = employees.flatMap((employee) =>
    requirements.map((req) =>
      withTenant(tenantId, {
        employeeId: employee.id,
        requirementId: req.id,
      })
    )
  );

  await prisma.employeeOnboardingItem.createMany({
    data,
    skipDuplicates: true,
  });
}

export async function listEmployeeOnboardingItems(
  tenantId: string,
  employeeId: string
): Promise<OnboardingItemRecord[]> {
  await syncEmployeeOnboardingItems(tenantId, employeeId);

  const rows = await prisma.employeeOnboardingItem.findMany({
    where: { tenantId, employeeId },
    include: {
      requirement: true,
      document: { select: { id: true, title: true } },
    },
    orderBy: [{ requirement: { sortOrder: "asc" } }],
  });

  return rows.map(serializeItem);
}

export async function listTeamOnboardingSummaries(
  tenantId: string
): Promise<EmployeeOnboardingSummary[]> {
  await ensureDefaultOnboardingRequirements(tenantId);
  await syncAllEmployeesOnboardingItems(tenantId);

  const employees = await prisma.employee.findMany({
    where: { tenantId, isActive: true },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      onboardingStatus: true,
      onboardingCompletedAt: true,
      onboardingItems: {
        where: {
          requirement: { isActive: true, isRequired: true },
        },
        select: { status: true },
      },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });

  return employees.map((employee) => {
    const requiredCount = employee.onboardingItems.length;
    const completedCount = employee.onboardingItems.filter((item) =>
      ["COMPLETED", "WAIVED"].includes(item.status)
    ).length;

    return {
      employeeId: employee.id,
      firstName: employee.firstName,
      lastName: employee.lastName,
      email: employee.email,
      onboardingStatus: employee.onboardingStatus,
      onboardingCompletedAt: employee.onboardingCompletedAt?.toISOString() ?? null,
      completedCount,
      requiredCount,
    };
  });
}

function isItemSatisfied(status: OnboardingItemStatus): boolean {
  return status === "COMPLETED" || status === "WAIVED";
}

export async function refreshEmployeeOnboardingStatus(
  tenantId: string,
  employeeId: string
): Promise<OnboardingStatus> {
  const items = await prisma.employeeOnboardingItem.findMany({
    where: {
      tenantId,
      employeeId,
      requirement: { isActive: true, isRequired: true },
    },
    select: { status: true },
  });

  let status: OnboardingStatus = "NOT_STARTED";

  if (items.length === 0) {
    status = "COMPLETE";
  } else if (items.every((item) => isItemSatisfied(item.status))) {
    status = items.some((item) => item.status === "WAIVED")
      ? "WAIVED"
      : "COMPLETE";
  } else if (items.some((item) => item.status !== "PENDING")) {
    status = "IN_PROGRESS";
  }

  const completedAt =
    status === "COMPLETE" || status === "WAIVED" ? new Date() : null;

  await prisma.employee.update({
    where: { id: employeeId },
    data: {
      onboardingStatus: status,
      onboardingCompletedAt: completedAt,
    },
  });

  return status;
}

export async function completeOnboardingItem(
  tenantId: string,
  employeeId: string,
  itemId: string,
  input: {
    signatureName?: string;
    signatureText?: string;
    documentId?: string;
  }
): Promise<OnboardingItemRecord> {
  const item = await prisma.employeeOnboardingItem.findFirst({
    where: { id: itemId, tenantId, employeeId },
    include: { requirement: true, document: { select: { id: true, title: true } } },
  });

  if (!item) {
    throw new ApiError(404, "Onboarding item not found.");
  }

  if (item.status === "WAIVED" || item.status === "COMPLETED") {
    throw new ApiError(400, "This onboarding step is already finished.");
  }

  const { requirement } = item;

  if (requirement.requiresSignature) {
    if (!input.signatureName?.trim() || !input.signatureText?.trim()) {
      throw new ApiError(400, "Signature name and acknowledgment text are required.");
    }
  }

  const documentId = input.documentId ?? item.documentId;

  if (requirement.requiresUpload && !documentId) {
    throw new ApiError(400, "Upload a document before completing this step.");
  }

  if (documentId) {
    const doc = await prisma.employeeDocument.findFirst({
      where: { id: documentId, tenantId, employeeId },
    });
    if (!doc) {
      throw new ApiError(404, "Linked document not found.");
    }
  }

  const now = new Date();
  const nextStatus: OnboardingItemStatus = "COMPLETED";

  const updated = await prisma.employeeOnboardingItem.update({
    where: { id: itemId },
    data: {
      status: nextStatus,
      signatureName: input.signatureName?.trim() ?? item.signatureName,
      signatureText: input.signatureText?.trim() ?? item.signatureText,
      signedAt: requirement.requiresSignature ? now : item.signedAt,
      documentId,
      completedAt: now,
    },
    include: {
      requirement: true,
      document: { select: { id: true, title: true } },
    },
  });

  await refreshEmployeeOnboardingStatus(tenantId, employeeId);
  return serializeItem(updated);
}

export async function waiveOnboardingItem(
  tenantId: string,
  employeeId: string,
  itemId: string,
  waivedByUserId: string,
  note: string
): Promise<OnboardingItemRecord> {
  const item = await prisma.employeeOnboardingItem.findFirst({
    where: { id: itemId, tenantId, employeeId },
    include: { requirement: true, document: { select: { id: true, title: true } } },
  });

  if (!item) {
    throw new ApiError(404, "Onboarding item not found.");
  }

  const updated = await prisma.employeeOnboardingItem.update({
    where: { id: itemId },
    data: {
      status: "WAIVED",
      waivedByUserId,
      waivedAt: new Date(),
      waiveNote: note.trim(),
      completedAt: new Date(),
    },
    include: {
      requirement: true,
      document: { select: { id: true, title: true } },
    },
  });

  await refreshEmployeeOnboardingStatus(tenantId, employeeId);
  return serializeItem(updated);
}

export async function assertEmployeeOnboardingComplete(
  tenantId: string,
  employeeId: string
): Promise<void> {
  const settings = await getTenantSettings(tenantId);

  if (!settings.requireOnboardingComplete) return;

  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, tenantId },
    select: {
      firstName: true,
      lastName: true,
      onboardingStatus: true,
    },
  });

  if (!employee) {
    throw new ApiError(404, "Employee not found for this company.");
  }

  if (
    employee.onboardingStatus !== "COMPLETE" &&
    employee.onboardingStatus !== "WAIVED"
  ) {
    throw new ApiError(
      400,
      `Cannot schedule ${employee.firstName} ${employee.lastName} until onboarding is complete.`
    );
  }
}
