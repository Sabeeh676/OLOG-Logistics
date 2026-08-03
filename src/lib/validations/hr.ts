import { z } from "zod";
import { EMPLOYEE_DOCUMENT_CATEGORIES } from "@/lib/hr/document-categories";

const documentCategorySchema = z.enum(EMPLOYEE_DOCUMENT_CATEGORIES);

export const createEmployeeDocumentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  category: documentCategorySchema.default("OTHER"),
  fileName: z.string().trim().min(1).max(255),
  contentBase64: z.string().min(1),
  notes: z.string().trim().max(2000).optional(),
  expiresAt: z.string().optional(),
  onboardingItemId: z.string().uuid().optional(),
});

export const createOnboardingRequirementSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  requiresUpload: z.boolean().optional(),
  requiresSignature: z.boolean().optional(),
  documentCategory: documentCategorySchema.optional(),
  isRequired: z.boolean().optional(),
});

export const updateOnboardingRequirementSchema =
  createOnboardingRequirementSchema.partial().extend({
    isActive: z.boolean().optional(),
  });

export const completeOnboardingItemSchema = z.object({
  signatureName: z.string().trim().min(1).max(120).optional(),
  signatureText: z.string().trim().min(1).max(500).optional(),
  documentId: z.string().uuid().optional(),
});

export const waiveOnboardingItemSchema = z.object({
  note: z.string().trim().min(1).max(500),
});

export const rejectDocumentSchema = z.object({
  note: z.string().trim().min(1).max(500),
});

export const createCompanySopSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  fileName: z.string().trim().min(1).max(255),
  contentBase64: z.string().min(1),
});
