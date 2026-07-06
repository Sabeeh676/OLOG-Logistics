import { requireApiSession } from "@/lib/auth/api-auth";
import { requireAnyPermission } from "@/lib/security/require-permission";

/** Read access for team chat, announcements, and contacts (mobile + web). */
export async function requireCommunicationsReadAccess() {
  await requireAnyPermission([
    "communications.participate",
    "communications.post",
    "communications.manage_groups",
  ]);
  return requireApiSession();
}

/** Send messages and create conversations. */
export async function requireCommunicationsWriteAccess() {
  await requireAnyPermission([
    "communications.participate",
    "communications.post",
    "communications.manage_groups",
  ]);
  return requireApiSession();
}
