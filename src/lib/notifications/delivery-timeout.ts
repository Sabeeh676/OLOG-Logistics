/** Shared delivery timeouts so Twilio/SMTP hangs cannot stall API requests. */

export const EMAIL_SEND_TIMEOUT_MS = 10_000;
export const SMS_SEND_TIMEOUT_MS = 8_000;

export class DeliveryTimeoutError extends Error {
  readonly timeoutMs: number;

  constructor(channel: "email" | "sms", timeoutMs: number) {
    super(
      `${channel === "email" ? "Email" : "SMS"} provider timed out after ${timeoutMs}ms.`
    );
    this.name = "DeliveryTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

/**
 * Runs an async delivery call with a hard deadline.
 * Pass `signal` into fetch-based providers; SMTP uses the race only.
 */
export async function withDeliveryTimeout<T>(
  channel: "email" | "sms",
  timeoutMs: number,
  operation: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const result = await Promise.race([
      operation(controller.signal),
      new Promise<never>((_, reject) => {
        const onAbort = () => {
          reject(new DeliveryTimeoutError(channel, timeoutMs));
        };
        if (controller.signal.aborted) {
          onAbort();
          return;
        }
        controller.signal.addEventListener("abort", onAbort, { once: true });
      }),
    ]);
    return result;
  } catch (error) {
    if (error instanceof DeliveryTimeoutError) {
      throw error;
    }
    if (controller.signal.aborted) {
      throw new DeliveryTimeoutError(channel, timeoutMs);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
