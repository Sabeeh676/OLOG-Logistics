import { sendEmail } from "@/lib/notifications/email";
import { buildEmployeeInviteEmail } from "@/lib/notifications/email-templates";

export async function sendEmployeeInviteEmail(input: {
  to: string;
  employeeName: string;
  tenantName: string;
  activationUrl: string;
  expiresAt: Date;
}): Promise<{ sent: boolean; error?: string }> {
  const content = buildEmployeeInviteEmail({
    employeeName: input.employeeName,
    tenantName: input.tenantName,
    activationUrl: input.activationUrl,
    expiresAt: input.expiresAt,
  });

  try {
    await sendEmail({
      to: input.to,
      subject: content.subject,
      text: content.text,
      html: content.html,
    });
    return { sent: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send invite email.";
    console.error("[invite:email]", message);
    return { sent: false, error: message };
  }
}
