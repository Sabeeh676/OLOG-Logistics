import { z } from "zod";
import {
  SECURITY_PERMISSIONS,
  WORKFORCE_ROLE_SLUGS,
  parsePermissionMap,
  type SecurityPermissionMap,
  type WorkforceRoleSlug,
} from "@/lib/security/permissions";

export const updateSecurityProfileSchema = z.object({
  roleSlug: z.enum(WORKFORCE_ROLE_SLUGS),
  permissions: z
    .record(z.string(), z.boolean())
    .transform((raw) => parsePermissionMap(raw)),
});

export const setWorkforceRolesSchema = z.object({
  roleSlugs: z.array(z.enum(WORKFORCE_ROLE_SLUGS)).max(3),
});

export type UpdateSecurityProfileInput = z.infer<typeof updateSecurityProfileSchema>;
export type SetWorkforceRolesInput = z.infer<typeof setWorkforceRolesSchema>;

export function serializeSecurityProfile(profile: {
  roleSlug: WorkforceRoleSlug;
  permissions: SecurityPermissionMap;
  isSystem: boolean;
}) {
  return {
    roleSlug: profile.roleSlug,
    permissions: profile.permissions,
    isSystem: profile.isSystem,
  };
}

export function serializeWorkforceRoles(roleSlugs: WorkforceRoleSlug[]) {
  return { roleSlugs };
}
