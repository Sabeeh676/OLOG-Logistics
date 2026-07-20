import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { env } from "@/lib/env";
import { isProductionDeploy } from "@/lib/env/production";
import {
  EMAIL_SEND_TIMEOUT_MS,
  withDeliveryTimeout,
} from "@/lib/notifications/delivery-timeout";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
};

type MailTransporter = ReturnType<typeof nodemailer.createTransport>;

let transporter: MailTransporter | null = null;

function buildTransportOptions(): SMTPTransport.Options {
  const options: SMTPTransport.Options = {
    host: env.email.smtpHost,
    port: env.email.smtpPort,
    secure: env.email.smtpSecure,
    connectionTimeout: EMAIL_SEND_TIMEOUT_MS,
    greetingTimeout: EMAIL_SEND_TIMEOUT_MS,
    socketTimeout: EMAIL_SEND_TIMEOUT_MS,
  };

  if (env.email.smtpUser && env.email.smtpPass) {
    options.auth = {
      user: env.email.smtpUser,
      pass: env.email.smtpPass,
    };
  }

  if (env.email.smtpPort === 465 && !env.email.smtpSecure) {
    options.secure = true;
  }

  return options;
}

function getLiveTransporter(): MailTransporter {
  if (!transporter) {
    transporter = nodemailer.createTransport(buildTransportOptions());
  }

  return transporter;
}

function normalizeRecipients(to: string | string[]): string[] {
  const list = Array.isArray(to) ? to : [to];
  return [
    ...new Set(list.map((email) => email.trim().toLowerCase()).filter(Boolean)),
  ];
}

function logDevelopmentStub(input: SendEmailInput, recipients: string[]): void {
  if (env.nodeEnv !== "development" && !isProductionDeploy()) {
    return;
  }

  console.info("[email:stub]", {
    enabled: env.email.enabled,
    from: env.email.from,
    to: recipients,
    subject: input.subject,
    text: input.text,
  });
}

/** Sends email via SMTP when EMAIL_ENABLED=true; otherwise logs in development. */
export async function sendEmail(input: SendEmailInput): Promise<void> {
  const recipients = normalizeRecipients(input.to);
  if (recipients.length === 0) return;

  if (!env.email.enabled) {
    logDevelopmentStub(input, recipients);
    return;
  }

  const transport = getLiveTransporter();
  await withDeliveryTimeout("email", EMAIL_SEND_TIMEOUT_MS, async () => {
    await transport.sendMail({
      from: env.email.from,
      to: recipients.join(", "),
      subject: input.subject,
      text: input.text,
      html: input.html ?? undefined,
    });
  });
}

/** Verifies SMTP connectivity — use during deploy smoke tests. */
export async function verifyEmailTransport(): Promise<void> {
  if (!env.email.enabled) {
    throw new Error("EMAIL_ENABLED is not true.");
  }

  const transport = getLiveTransporter();
  await withDeliveryTimeout("email", EMAIL_SEND_TIMEOUT_MS, async () => {
    await transport.verify();
  });
}

/** Fire-and-forget helper — never blocks the caller on email failures. */
export function queueEmail(input: SendEmailInput): void {
  void sendEmail(input).catch((error) => {
    console.error("[email:error]", error instanceof Error ? error.message : error);
  });
}
