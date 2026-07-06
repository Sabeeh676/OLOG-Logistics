import { resolvePublicAppUrl } from "@/lib/http/public-origin";
import { buildPasswordResetEmail } from "@/lib/notifications/email-templates";
import { queueEmail } from "@/lib/notifications/email";
import { isSmsDeliveryEnabled, sendSms } from "@/lib/notifications/sms";
import { normalizePhoneForSms } from "@/lib/phone/normalize";
import { env } from "@/lib/env";
import {
  assignTemporaryPassword,
  isPasswordResetCooldownActive,
} from "@/lib/auth/temporary-password";
import { buildEmployeeInviteSmsBody } from "@/lib/users/sms-invite";
import { prisma } from "@/lib/prisma";

export type PasswordResetDelivery = "sms" | "email" | "auto";

export const FORGOT_PASSWORD_SUCCESS_MESSAGE =
  "If an account exists for that email, a temporary password has been sent. Check your text messages or email, then sign in and choose a new password.";

type ResetCandidate = {
  id: string;
  email: string;
  tempPasswordIssuedAt: Date | null;
  tenant: { name: string } | null;
  employee: {
    firstName: string;
    lastName: string;
    phone: string | null;
    isActive: boolean;
  } | null;
};

async function findResetCandidate(email: string): Promise<ResetCandidate | null> {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findFirst({
    where: {
      email: { equals: normalizedEmail, mode: "insensitive" },
      isActive: true,
      tenantId: { not: null },
    },
    select: {
      id: true,
      email: true,
      tempPasswordIssuedAt: true,
      tenant: { select: { name: true } },
      employee: {
        select: {
          firstName: true,
          lastName: true,
          phone: true,
          isActive: true,
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  if (!user) {
    return null;
  }

  if (user.employee && !user.employee.isActive) {
    return null;
  }

  return user;
}

function resolveEmployeeName(candidate: ResetCandidate): string {
  if (candidate.employee) {
    return `${candidate.employee.firstName} ${candidate.employee.lastName}`.trim();
  }
  return candidate.email.split("@")[0] ?? "there";
}

function canDeliverSms(phone: string | null | undefined): boolean {
  if (!normalizePhoneForSms(phone ?? "")) {
    return false;
  }
  return isSmsDeliveryEnabled() || env.nodeEnv === "development";
}

function canDeliverEmail(): boolean {
  return env.email.enabled || env.nodeEnv === "development";
}

function pickDeliveryChannel(
  delivery: PasswordResetDelivery,
  phone: string | null | undefined
): "sms" | "email" | null {
  const smsOk = canDeliverSms(phone);
  const emailOk = canDeliverEmail();

  switch (delivery) {
    case "sms":
      return smsOk ? "sms" : null;
    case "email":
      return emailOk ? "email" : null;
    case "auto":
      if (smsOk) return "sms";
      if (emailOk) return "email";
      return null;
    default:
      return null;
  }
}

export async function requestForgotPasswordReset(input: {
  email: string;
  delivery: PasswordResetDelivery;
  appBaseUrl?: string;
}): Promise<{ sent: boolean; channel?: "sms" | "email" }> {
  const candidate = await findResetCandidate(input.email);
  if (!candidate) {
    return { sent: false };
  }

  if (isPasswordResetCooldownActive(candidate.tempPasswordIssuedAt)) {
    return { sent: true };
  }

  const channel = pickDeliveryChannel(
    input.delivery,
    candidate.employee?.phone ?? null
  );

  if (!channel) {
    return { sent: false };
  }

  const { tempPassword, expiresAt } = await assignTemporaryPassword(candidate.id);
  const tenantName = candidate.tenant?.name ?? "Your company";
  const employeeName = resolveEmployeeName(candidate);
  const loginUrl = `${(input.appBaseUrl ?? resolvePublicAppUrl()).replace(/\/$/, "")}/login`;

  if (channel === "sms") {
    const phone = candidate.employee?.phone;
    const normalizedPhone = normalizePhoneForSms(phone ?? "");
    if (!normalizedPhone) {
      return { sent: false };
    }

    const body = buildEmployeeInviteSmsBody({
      employeeName,
      tenantName,
      email: candidate.email,
      tempPassword,
      loginUrl,
      expiresAt,
    });

    try {
      const smsSent = await sendSms({ to: normalizedPhone, body });
      if (!smsSent && isSmsDeliveryEnabled()) {
        return { sent: false };
      }
      return { sent: true, channel: "sms" };
    } catch (error) {
      console.error("[forgot-password:sms]", error);
      return { sent: false };
    }
  }

  const emailContent = buildPasswordResetEmail({
    recipientName: employeeName,
    tenantName,
    email: candidate.email,
    tempPassword,
    loginUrl,
    expiresAt,
  });

  queueEmail({
    to: candidate.email,
    subject: emailContent.subject,
    text: emailContent.text,
    html: emailContent.html,
  });

  return { sent: true, channel: "email" };
}
