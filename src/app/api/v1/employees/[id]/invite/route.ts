import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { ensureAuthSchema } from "@/lib/db/ensure-auth-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolvePublicAppUrl } from "@/lib/http/public-origin";
import { isSmsDeliveryEnabled } from "@/lib/notifications/sms";
import { createUserInvitation } from "@/lib/users/invitations";
import { sendEmployeeInviteEmail } from "@/lib/users/invite-email";
import { provisionUserForEmployee } from "@/lib/users/provision-user";
import { issueEmployeeSmsTempPassword, shouldSendSmsTempPassword } from "@/lib/users/sms-invite";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { requirePermission } from "@/lib/security/require-permission";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    await ensureAuthSchema();
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("employees.manage", user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const employee = await prisma.employee.findFirst({
      where: { id, tenantId, isActive: true },
    });

    if (!employee) {
      throw new ApiError(404, "Employee not found");
    }

    const provisioned = await provisionUserForEmployee(tenantId, {
      id: employee.id,
      email: employee.email,
      role: employee.role,
      firstName: employee.firstName,
      lastName: employee.lastName,
    });

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true },
    });

    const tenantName = tenant?.name ?? "Your company";
    const employeeName = `${employee.firstName} ${employee.lastName}`.trim();
    const appBaseUrl = resolvePublicAppUrl(request);

    let smsResult: Awaited<ReturnType<typeof issueEmployeeSmsTempPassword>> | null =
      null;
    let smsError: string | null = null;

    if (shouldSendSmsTempPassword(employee.phone)) {
      try {
        smsResult = await issueEmployeeSmsTempPassword({
          tenantId,
          userId: provisioned.userId,
          phone: employee.phone!,
          email: employee.email,
          employeeName,
          tenantName,
          appBaseUrl,
        });
        if (smsResult.smsError) {
          smsError = smsResult.smsError;
        }
      } catch (error) {
        smsError =
          error instanceof Error ? error.message : "SMS delivery failed.";
        console.error("[invite:sms]", smsError);
      }
    }

    const invite = await createUserInvitation(tenantId, provisioned.userId, {
      appBaseUrl,
    });

    const emailResult = await sendEmployeeInviteEmail({
      to: employee.email,
      employeeName,
      tenantName,
      activationUrl: invite.activationUrl,
      expiresAt: invite.expiresAt,
    });

    const smsConfigured = isSmsDeliveryEnabled();
    let message = smsResult?.smsSent
      ? emailResult.sent
        ? "Temporary password sent by SMS. Activation link emailed to the employee."
        : "Temporary password sent by SMS. Share the activation link manually — email could not be sent."
      : employee.phone?.trim()
        ? smsConfigured
          ? "Activation link generated. SMS delivery failed — check the phone number and Twilio settings."
          : "Activation link generated. SMS is not enabled — configure Twilio or share the activation link manually."
        : "Activation link generated and emailed to the employee when SMTP is enabled. Add a phone number to send SMS temp passwords.";

    if (smsError) {
      const smsHint = smsError.includes("daily messages limit")
        ? "Twilio daily SMS limit reached — use the activation link instead."
        : "SMS could not be sent — use the activation link instead.";
      message = `Activation link generated. ${smsHint}`;
    } else if (!emailResult.sent) {
      message =
        "Activation link generated. Email could not be sent — share the activation link manually.";
    } else if (emailResult.sent && !smsResult?.smsSent && !employee.phone?.trim()) {
      message = "Activation link emailed to the employee.";
    }

    return jsonCreated({
      employeeId: employee.id,
      userId: provisioned.userId,
      activationUrl: invite.activationUrl,
      expiresAt: invite.expiresAt.toISOString(),
      smsSent: Boolean(smsResult?.smsSent),
      smsError,
      emailSent: emailResult.sent,
      emailError: emailResult.error ?? null,
      tempPasswordIssued: Boolean(smsResult),
      smsPhone: smsResult?.normalizedPhone ?? null,
      message,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
