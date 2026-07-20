import { ApiError } from "@/lib/api/errors";
import { resolvePublicAppUrl } from "@/lib/http/public-origin";
import { buildPasswordResetEmail } from "@/lib/notifications/email-templates";
import { sendEmail } from "@/lib/notifications/email";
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

type ResetEmployee = {
  firstName: string;
  lastName: string;
  phone: string | null;
  isActive: boolean;
};

type ResetCandidate = {
  id: string;
  email: string;
  tenantId: string;
  tempPasswordIssuedAt: Date | null;
  tenant: { name: string } | null;
  employee: ResetEmployee | null;
};

async function findResetCandidate(email: string): Promise<ResetCandidate | null> {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findFirst({
    where: {
      email: { equals: normalizedEmail, mode: "insensitive" },
      isActive: true,
    },
    select: {
      id: true,
      email: true,
      tenantId: true,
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

/** Phone lives on the employee row; fall back to email match when user_id is not linked yet. */
async function resolveResetEmployee(
  candidate: ResetCandidate
): Promise<ResetEmployee | null> {
  if (candidate.employee?.isActive && candidate.employee.phone?.trim()) {
    return candidate.employee;
  }

  const byEmail = await prisma.employee.findFirst({
    where: {
      tenantId: candidate.tenantId,
      email: { equals: candidate.email, mode: "insensitive" },
      isActive: true,
    },
    select: {
      id: true,
      userId: true,
      firstName: true,
      lastName: true,
      phone: true,
      isActive: true,
    },
    orderBy: { updatedAt: "desc" },
  });

  if (!byEmail) {
    return null;
  }

  if (!byEmail.userId) {
    await prisma.employee.update({
      where: { id: byEmail.id },
      data: { userId: candidate.id },
    });
  }

  return {
    firstName: byEmail.firstName,
    lastName: byEmail.lastName,
    phone: byEmail.phone,
    isActive: byEmail.isActive,
  };
}

function resolveEmployeeName(
  candidate: ResetCandidate,
  employee: ResetEmployee | null
): string {
  if (employee) {
    return `${employee.firstName} ${employee.lastName}`.trim();
  }
  return candidate.email.split("@")[0] ?? "there";
}

function assertExplicitDeliveryAvailable(
  delivery: PasswordResetDelivery,
  phone: string | null | undefined
): void {
  if (delivery === "sms") {
    if (!isSmsDeliveryEnabled()) {
      throw new ApiError(
        503,
        "SMS password reset is not configured. Choose email delivery or contact your administrator."
      );
    }
    if (!normalizePhoneForSms(phone ?? "")) {
      throw new ApiError(
        400,
        "No valid mobile number is on file for this account. Ask your administrator to add one, or choose email delivery."
      );
    }
    return;
  }

  if (delivery === "email" && !canDeliverEmail()) {
    throw new ApiError(
      503,
      "Email password reset is not configured. Choose SMS delivery or contact your administrator."
    );
  }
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

  const employee = await resolveResetEmployee(candidate);
  const phone = employee?.phone ?? null;

  if (input.delivery !== "auto") {
    assertExplicitDeliveryAvailable(input.delivery, phone);
  }

  if (isPasswordResetCooldownActive(candidate.tempPasswordIssuedAt)) {
    return { sent: true };
  }

  const channel = pickDeliveryChannel(input.delivery, phone);

  if (!channel) {
    if (input.delivery === "auto") {
      console.warn("[forgot-password] No delivery channel available", {
        email: candidate.email,
        smsEnabled: isSmsDeliveryEnabled(),
        emailEnabled: canDeliverEmail(),
        hasPhone: Boolean(phone?.trim()),
      });
    }
    return { sent: false };
  }

  const { tempPassword, expiresAt } = await assignTemporaryPassword(candidate.id);
  const tenantName = candidate.tenant?.name ?? "Your company";
  const employeeName = resolveEmployeeName(candidate, employee);
  const loginUrl = `${(input.appBaseUrl ?? resolvePublicAppUrl()).replace(/\/$/, "")}/login`;

  if (channel === "sms") {
    const normalizedPhone = normalizePhoneForSms(phone ?? "");
    if (!normalizedPhone) {
      throw new ApiError(
        400,
        "No valid mobile number is on file for this account. Ask your administrator to add one, or choose email delivery."
      );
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
      if (smsSent || !isSmsDeliveryEnabled()) {
        console.info("[forgot-password:sms] sent", {
          email: candidate.email,
          to: normalizedPhone,
        });
        return { sent: true, channel: "sms" };
      }
      console.warn("[forgot-password:sms] provider rejected message", {
        email: candidate.email,
        to: normalizedPhone,
      });
    } catch (error) {
      console.error("[forgot-password:sms]", {
        email: candidate.email,
        to: normalizedPhone,
        error,
      });
    }

    // Soft-fail: try email when SMS timed out / failed (auto or as recovery).
    if (canDeliverEmail()) {
      const emailContent = buildPasswordResetEmail({
        recipientName: employeeName,
        tenantName,
        email: candidate.email,
        tempPassword,
        loginUrl,
        expiresAt,
      });

      try {
        await sendEmail({
          to: candidate.email,
          subject: emailContent.subject,
          text: emailContent.text,
          html: emailContent.html,
        });
        console.info("[forgot-password:email] fallback-after-sms", {
          email: candidate.email,
        });
        return { sent: true, channel: "email" };
      } catch (error) {
        console.error("[forgot-password:email] fallback-after-sms", {
          email: candidate.email,
          error,
        });
      }
    }

    // Password was issued; never hang or 502 the public form — generic UI message still applies.
    return { sent: false };
  }

  const emailContent = buildPasswordResetEmail({
    recipientName: employeeName,
    tenantName,
    email: candidate.email,
    tempPassword,
    loginUrl,
    expiresAt,
  });

  try {
    await sendEmail({
      to: candidate.email,
      subject: emailContent.subject,
      text: emailContent.text,
      html: emailContent.html,
    });
    console.info("[forgot-password:email] sent", { email: candidate.email });
    return { sent: true, channel: "email" };
  } catch (error) {
    console.error("[forgot-password:email]", {
      email: candidate.email,
      error,
    });
    // Soft-fail: keep generic success response at the API layer (no user enumeration / no hang).
    return { sent: false };
  }
}
