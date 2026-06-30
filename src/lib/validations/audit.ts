import { z } from "zod";
import { AUDIT_ACTIONS, type AuditAction } from "@/lib/audit/types";

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format");

const auditActionValues = Object.values(AUDIT_ACTIONS) as [
  AuditAction,
  ...AuditAction[],
];

export const auditLogQuerySchema = z.object({
  userId: z.string().uuid().optional(),
  action: z.enum(auditActionValues).optional(),
  startDate: dateKey.optional(),
  endDate: dateKey.optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(50),
});
