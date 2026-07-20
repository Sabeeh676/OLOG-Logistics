import { ApiError } from "@/lib/api/errors";
import { assignTemporaryPassword } from "@/lib/auth/temporary-password";
import { resolvePublicAppUrl } from "@/lib/http/public-origin";
import { normalizePhoneForSms } from "@/lib/phone/normalize";
import { isSmsDeliveryEnabled, sendSms } from "@/lib/notifications/sms";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export function shouldSendSmsTempPassword(phone: string | null | undefined): boolean {
  if (!phone?.trim()) {
    return false;
  }
  return isSmsDeliveryEnabled() || env.nodeEnv === "development";
}

export function buildEmployeeInviteSmsBody(input: {
  employeeName: string;
  tenantName: string;
  email: string;
  tempPassword: string;
  loginUrl: string;
  expiresAt: Date;
}): string {
  const expiry = input.expiresAt.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return [
    `${input.tenantName} — OLOG portal login`,
    `Hi ${input.employeeName},`,
    `Email: ${input.email}`,
    `Temp password: ${input.tempPassword}`,
    `Sign in: ${input.loginUrl}`,
    `Change your password after first login. Expires ${expiry}.`,
  ].join("\n");
}

export async function issueEmployeeSmsTempPassword(input: {
  tenantId: string;
  userId: string;
  phone: string;
  email: string;
  employeeName: string;
  tenantName: string;
  appBaseUrl?: string;
}): Promise<{
  tempPassword: string;
  expiresAt: Date;
  smsSent: boolean;
  normalizedPhone: string;
  smsError?: string;
}> {
  const normalizedPhone = normalizePhoneForSms(input.phone);
  if (!normalizedPhone) {
    throw new ApiError(400, "Employee phone number is missing or invalid for SMS.");
  }

  const user = await prisma.user.findFirst({
    where: { id: input.userId, tenantId: input.tenantId, isActive: true },
    select: { id: true, passwordHash: true, mustChangePassword: true },
  });

  if (!user) {
    throw new ApiError(404, "User account not found for this employee.");
  }

  if (user.passwordHash && !user.mustChangePassword) {
    throw new ApiError(400, "This employee has already activated their account.");
  }

  const { tempPassword, expiresAt } = await assignTemporaryPassword(input.userId);

  const loginUrl = `${(input.appBaseUrl ?? resolvePublicAppUrl()).replace(/\/$/, "")}/login`;
  const body = buildEmployeeInviteSmsBody({
    employeeName: input.employeeName,
    tenantName: input.tenantName,
    email: input.email,
    tempPassword,
    loginUrl,
    expiresAt,
  });

  let smsSent = false;
  try {
    smsSent = await sendSms({ to: normalizedPhone, body });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send SMS invite.";
    console.error("[invite:sms]", message);
    return {
      tempPassword,
      expiresAt,
      smsSent: false,
      normalizedPhone,
      smsError: message,
    };
  }

  if (!smsSent && isSmsDeliveryEnabled()) {
    return {
      tempPassword,
      expiresAt,
      smsSent: false,
      normalizedPhone,
      smsError: "SMS provider did not accept the message.",
    };
  }

  return {
    tempPassword,
    expiresAt,
    smsSent,
    normalizedPhone,
  };
}
