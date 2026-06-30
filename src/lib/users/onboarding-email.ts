import { queueEmail } from "@/lib/notifications/email";
import { buildTenantAdminOnboardingEmail } from "@/lib/notifications/email-templates";

type TenantAdminOnboardingEmailInput = {
  to: string;
  tenantName: string;
  adminName: string;
  activationUrl: string;
  expiresAt: Date;
};

export function sendTenantAdminOnboardingEmail(
  input: TenantAdminOnboardingEmailInput
): void {
  const content = buildTenantAdminOnboardingEmail({
    adminName: input.adminName,
    tenantName: input.tenantName,
    activationUrl: input.activationUrl,
    expiresAt: input.expiresAt,
  });

  queueEmail({
    to: input.to,
    subject: content.subject,
    text: content.text,
    html: content.html,
  });
}
