import { env } from "@/lib/env";

type ActivationEmailInput = {
  recipientName: string;
  headline: string;
  intro: string;
  activationUrl: string;
  expiresAt: Date;
  footerNote?: string;
};

function formatExpiry(expiresAt: Date): string {
  return expiresAt.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
}

export function buildActivationEmailContent(
  input: ActivationEmailInput
): { subject: string; text: string; html: string } {
  const expiresLabel = formatExpiry(input.expiresAt);
  const appName = env.app.name;
  const publicBase = env.app.url.replace(/\/$/, "");

  const subject = `${input.headline} — ${appName}`;
  const text = [
    `Hello ${input.recipientName},`,
    "",
    input.intro,
    "",
    `Activate your account: ${input.activationUrl}`,
    "",
    `This link expires on ${expiresLabel} (UTC).`,
    "",
    input.footerNote ??
      "If you did not expect this email, contact your administrator.",
    "",
    appName,
    publicBase,
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#0f2744;max-width:560px">
      <p>Hello ${input.recipientName},</p>
      <p>${input.intro}</p>
      <p style="margin:24px 0">
        <a href="${input.activationUrl}" style="background:#f97316;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold">
          Activate your account
        </a>
      </p>
      <p style="font-size:14px;color:#64748b">Or copy this link:<br><a href="${input.activationUrl}">${input.activationUrl}</a></p>
      <p style="font-size:14px;color:#64748b">This link expires on ${expiresLabel} (UTC).</p>
      <p style="font-size:14px;color:#64748b">${input.footerNote ?? "If you did not expect this email, contact your administrator."}</p>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0" />
      <p style="font-size:12px;color:#94a3b8">${appName} · <a href="${publicBase}">${publicBase}</a></p>
    </div>
  `.trim();

  return { subject, text, html };
}

export function buildTenantAdminOnboardingEmail(input: {
  adminName: string;
  tenantName: string;
  activationUrl: string;
  expiresAt: Date;
}) {
  return buildActivationEmailContent({
    recipientName: input.adminName,
    headline: `Activate your admin account for ${input.tenantName}`,
    intro: `Your company workspace "${input.tenantName}" has been provisioned on ${env.app.name}. Set a secure password to access your administrator dashboard.`,
    activationUrl: input.activationUrl,
    expiresAt: input.expiresAt,
    footerNote:
      "If you did not expect this email, contact your OLOG platform administrator.",
  });
}

export function buildEmployeeInviteEmail(input: {
  employeeName: string;
  tenantName: string;
  activationUrl: string;
  expiresAt: Date;
}) {
  return buildActivationEmailContent({
    recipientName: input.employeeName,
    headline: `You're invited to ${input.tenantName} on ${env.app.name}`,
    intro: `You have been invited to join "${input.tenantName}". Activate your portal account to view schedules, clock in, and manage your work.`,
    activationUrl: input.activationUrl,
    expiresAt: input.expiresAt,
  });
}

export function buildPasswordResetEmail(input: {
  recipientName: string;
  tenantName: string;
  email: string;
  tempPassword: string;
  loginUrl: string;
  expiresAt: Date;
}) {
  const expiresLabel = formatExpiry(input.expiresAt);
  const appName = env.app.name;

  const subject = `Your temporary ${appName} password — ${input.tenantName}`;
  const text = [
    `Hello ${input.recipientName},`,
    "",
    `We received a request to reset your password for ${input.tenantName} on ${appName}.`,
    "",
    `Sign in with:`,
    `Email: ${input.email}`,
    `Temporary password: ${input.tempPassword}`,
    "",
    `Login: ${input.loginUrl}`,
    "",
    `You will be asked to choose a new password immediately after signing in.`,
    `This temporary password expires on ${expiresLabel} (UTC).`,
    "",
    "If you did not request this, contact your supervisor or administrator.",
    "",
    appName,
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#0f2744;max-width:560px">
      <p>Hello ${input.recipientName},</p>
      <p>We received a request to reset your password for <strong>${input.tenantName}</strong> on ${appName}.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin:20px 0">
        <p style="margin:0 0 8px"><strong>Email:</strong> ${input.email}</p>
        <p style="margin:0"><strong>Temporary password:</strong> <code style="font-size:18px;letter-spacing:1px">${input.tempPassword}</code></p>
      </div>
      <p style="margin:24px 0">
        <a href="${input.loginUrl}" style="background:#f97316;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold">
          Sign in
        </a>
      </p>
      <p style="font-size:14px;color:#64748b">You will be asked to choose a new password right after signing in.</p>
      <p style="font-size:14px;color:#64748b">This temporary password expires on ${expiresLabel} (UTC).</p>
      <p style="font-size:14px;color:#64748b">If you did not request this, contact your supervisor or administrator.</p>
    </div>
  `.trim();

  return { subject, text, html };
}
