import { generateTemporaryPassword } from "@/lib/auth/temp-password";
import { hashPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/prisma";

export const TEMP_PASSWORD_TTL_HOURS = 72;

export type TemporaryPasswordIssueResult = {
  tempPassword: string;
  expiresAt: Date;
  issuedAt: Date;
};

/** Sets a one-time temporary password and flags the account for mandatory change on login. */
export async function assignTemporaryPassword(
  userId: string
): Promise<TemporaryPasswordIssueResult> {
  const tempPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(tempPassword);
  const issuedAt = new Date();
  const expiresAt = new Date(
    issuedAt.getTime() + TEMP_PASSWORD_TTL_HOURS * 60 * 60 * 1000
  );

  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash,
      mustChangePassword: true,
      tempPasswordIssuedAt: issuedAt,
    },
  });

  return { tempPassword, expiresAt, issuedAt };
}

const RESET_COOLDOWN_MS = 2 * 60 * 1000;

export function isPasswordResetCooldownActive(
  tempPasswordIssuedAt: Date | null | undefined
): boolean {
  if (!tempPasswordIssuedAt) {
    return false;
  }
  return Date.now() - tempPasswordIssuedAt.getTime() < RESET_COOLDOWN_MS;
}
