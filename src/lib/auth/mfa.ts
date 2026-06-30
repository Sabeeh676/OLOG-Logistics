import { createHash, randomBytes } from "crypto";
import { ApiError } from "@/lib/api/errors";
import { verifyPassword } from "@/lib/auth/password";
import {
  buildOtpAuthUri,
  buildQrCodeDataUrl,
  encryptTotpSecret,
  generateTotpSecret,
  resolveTotpSecret,
  verifyTotpCode,
} from "@/lib/auth/totp";
import type { UserSecuritySettings } from "@/lib/auth/types";
import { prisma } from "@/lib/prisma";

const BACKUP_CODE_COUNT = 10;

function normalizeBackupCode(code: string): string {
  return code.replace(/\s|-/g, "").toUpperCase();
}

function hashBackupCode(code: string): string {
  return createHash("sha256").update(normalizeBackupCode(code)).digest("hex");
}

function generateBackupCodes(): string[] {
  return Array.from({ length: BACKUP_CODE_COUNT }, () => {
    const raw = randomBytes(5).toString("hex").toUpperCase();
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
}

export function userRequiresMfa(user: {
  mfaEnabled: boolean;
  mfaVerifiedAt: Date | null;
  twoFactorSecret: string | null;
}): boolean {
  if (!user.mfaEnabled || !user.mfaVerifiedAt) {
    return false;
  }
  return Boolean(resolveTotpSecret(user.twoFactorSecret));
}

export async function getUserSecuritySettings(
  userId: string
): Promise<UserSecuritySettings> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      mfaEnabled: true,
      mfaVerifiedAt: true,
      twoFactorSecret: true,
      _count: { select: { mfaBackupCodes: { where: { usedAt: null } } } },
    },
  });

  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  const hasResolvableSecret = Boolean(resolveTotpSecret(user.twoFactorSecret));

  return {
    mfaEnabled: user.mfaEnabled,
    mfaVerifiedAt: user.mfaVerifiedAt?.toISOString() ?? null,
    hasTwoFactorSecret: hasResolvableSecret,
    backupCodesRemaining: user._count.mfaBackupCodes,
    setupPending: hasResolvableSecret && !user.mfaVerifiedAt,
  };
}

export async function beginMfaSetup(userId: string, email: string) {
  const secret = generateTotpSecret();
  const otpauthUri = buildOtpAuthUri(email, secret);
  const qrCodeDataUrl = await buildQrCodeDataUrl(otpauthUri);

  await prisma.$transaction([
    prisma.mfaBackupCode.deleteMany({ where: { userId } }),
    prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorSecret: encryptTotpSecret(secret),
        mfaEnabled: false,
        mfaVerifiedAt: null,
      },
    }),
  ]);

  return {
    secret,
    otpauthUri,
    qrCodeDataUrl,
  };
}

export async function confirmMfaSetup(userId: string, code: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { twoFactorSecret: true },
  });

  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  const secret = resolveTotpSecret(user.twoFactorSecret);
  if (!secret) {
    throw new ApiError(400, "Start MFA setup before confirming.");
  }

  if (!(await verifyTotpCode(secret, code))) {
    throw new ApiError(401, "Invalid authenticator code.");
  }

  const backupCodes = generateBackupCodes();
  const now = new Date();

  await prisma.$transaction([
    prisma.mfaBackupCode.deleteMany({ where: { userId } }),
    prisma.mfaBackupCode.createMany({
      data: backupCodes.map((backupCode) => ({
        userId,
        codeHash: hashBackupCode(backupCode),
      })),
    }),
    prisma.user.update({
      where: { id: userId },
      data: {
        mfaEnabled: true,
        mfaVerifiedAt: now,
      },
    }),
  ]);

  const security = await getUserSecuritySettings(userId);
  return { security, backupCodes };
}

export async function disableMfa(
  userId: string,
  input: { password: string; code?: string }
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      passwordHash: true,
      twoFactorSecret: true,
      mfaEnabled: true,
      mfaVerifiedAt: true,
    },
  });

  if (!user?.passwordHash) {
    throw new ApiError(400, "Password verification is required to disable MFA.");
  }

  const validPassword = await verifyPassword(input.password, user.passwordHash);
  if (!validPassword) {
    throw new ApiError(401, "Current password is incorrect.");
  }

  if (user.mfaEnabled && user.mfaVerifiedAt) {
    const secret = resolveTotpSecret(user.twoFactorSecret);
    if (!secret) {
      throw new ApiError(400, "MFA is not fully configured.");
    }

    const code = input.code?.trim();
    if (!code) {
      throw new ApiError(400, "Authenticator or backup code is required.");
    }

    const verified =
      (await verifyTotpCode(secret, code)) ||
      (await consumeBackupCode(userId, code));

    if (!verified) {
      throw new ApiError(401, "Invalid authenticator or backup code.");
    }
  }

  await prisma.$transaction([
    prisma.mfaBackupCode.deleteMany({ where: { userId } }),
    prisma.user.update({
      where: { id: userId },
      data: {
        mfaEnabled: false,
        mfaVerifiedAt: null,
        twoFactorSecret: null,
      },
    }),
  ]);

  return getUserSecuritySettings(userId);
}

export async function verifyMfaForLogin(
  userId: string,
  code: string
): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      mfaEnabled: true,
      mfaVerifiedAt: true,
      twoFactorSecret: true,
    },
  });

  if (!user || !userRequiresMfa(user)) {
    throw new ApiError(400, "MFA is not enabled for this account.");
  }

  const secret = resolveTotpSecret(user.twoFactorSecret);
  if (!secret) {
    throw new ApiError(400, "MFA is not fully configured.");
  }

  if (await verifyTotpCode(secret, code)) {
    return true;
  }

  return consumeBackupCode(userId, code);
}

async function consumeBackupCode(userId: string, code: string): Promise<boolean> {
  const normalized = normalizeBackupCode(code);
  if (normalized.length < 8) {
    return false;
  }

  const hash = hashBackupCode(code);
  const backup = await prisma.mfaBackupCode.findFirst({
    where: { userId, codeHash: hash, usedAt: null },
  });

  if (!backup) {
    return false;
  }

  await prisma.mfaBackupCode.update({
    where: { id: backup.id },
    data: { usedAt: new Date() },
  });

  return true;
}
