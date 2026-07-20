import { env } from "@/lib/env";
import { isProductionDeploy } from "@/lib/env/production";
import {
  SMS_SEND_TIMEOUT_MS,
  withDeliveryTimeout,
} from "@/lib/notifications/delivery-timeout";

export type SendSmsInput = {
  to: string;
  body: string;
};

function logDevelopmentStub(input: SendSmsInput): void {
  if (env.nodeEnv !== "development" && !isProductionDeploy()) {
    return;
  }

  console.info("[sms:stub]", {
    enabled: env.sms.enabled,
    to: input.to,
    body: input.body,
  });
}

function assertSmsConfigured(): void {
  if (!env.sms.twilioAccountSid || !env.sms.twilioAuthToken || !env.sms.twilioFromNumber) {
    throw new Error(
      "SMS is enabled but Twilio is not configured (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER)."
    );
  }
}

/** Sends SMS via Twilio when SMS_ENABLED=true; otherwise logs in development. */
export async function sendSms(input: SendSmsInput): Promise<boolean> {
  if (!input.to.trim() || !input.body.trim()) {
    return false;
  }

  if (!env.sms.enabled) {
    logDevelopmentStub(input);
    return false;
  }

  assertSmsConfigured();

  const credentials = Buffer.from(
    `${env.sms.twilioAccountSid}:${env.sms.twilioAuthToken}`
  ).toString("base64");

  const response = await withDeliveryTimeout(
    "sms",
    SMS_SEND_TIMEOUT_MS,
    (signal) =>
      fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${env.sms.twilioAccountSid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${credentials}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            To: input.to,
            From: env.sms.twilioFromNumber!,
            Body: input.body,
          }),
          signal,
        }
      )
  );

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Twilio SMS failed (${response.status}): ${detail}`);
  }

  return true;
}

export function isSmsDeliveryEnabled(): boolean {
  return (
    env.sms.enabled &&
    Boolean(env.sms.twilioAccountSid) &&
    Boolean(env.sms.twilioAuthToken) &&
    Boolean(env.sms.twilioFromNumber)
  );
}
