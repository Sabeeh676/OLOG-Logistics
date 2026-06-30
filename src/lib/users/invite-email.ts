import { queueEmail } from "@/lib/notifications/email";
import { buildEmployeeInviteEmail } from "@/lib/notifications/email-templates";

export function sendEmployeeInviteEmail(input: {
  to: string;
  employeeName: string;
  tenantName: string;
  activationUrl: string;
  expiresAt: Date;
}): void {
  const content = buildEmployeeInviteEmail({
    employeeName: input.employeeName,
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
