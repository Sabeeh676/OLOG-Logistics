import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { signWebhookPayload } from "@/lib/webhooks/sign";
import type { WebhookEnvelope, WebhookEventType } from "@/lib/webhooks/types";

const WEBHOOK_TIMEOUT_MS = 10_000;

function buildEnvelope<TData extends Record<string, unknown>>(
  tenantId: string,
  event: WebhookEventType,
  data: TData
): WebhookEnvelope<TData> {
  return {
    id: randomUUID(),
    event,
    createdAt: new Date().toISOString(),
    tenantId,
    data,
  };
}

async function deliverToEndpoint(
  tenantId: string,
  endpoint: { id: string; url: string; secret: string },
  envelope: WebhookEnvelope<Record<string, unknown>>
) {
  const body = JSON.stringify(envelope);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = signWebhookPayload(endpoint.secret, timestamp, body);
  const started = Date.now();

  let statusCode: number | null = null;
  let success = false;
  let errorMessage: string | null = null;

  try {
    const response = await fetch(endpoint.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "OLOG-Webhooks/1.0",
        "X-OLOG-Event": envelope.event,
        "X-OLOG-Delivery-Id": envelope.id,
        "X-OLOG-Timestamp": timestamp,
        "X-OLOG-Signature": signature,
      },
      body,
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });

    statusCode = response.status;
    success = response.ok;

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      errorMessage = text
        ? `HTTP ${response.status}: ${text.slice(0, 500)}`
        : `HTTP ${response.status}`;
    }
  } catch (error) {
    errorMessage =
      error instanceof Error ? error.message : "Webhook delivery failed.";
  }

  await prisma.webhookDelivery.create({
    data: {
      tenantId,
      endpointId: endpoint.id,
      event: envelope.event,
      payload: envelope as Prisma.InputJsonValue,
      statusCode,
      success,
      errorMessage,
      durationMs: Date.now() - started,
    },
  });

  return success;
}

export async function deliverWebhookEvent(
  tenantId: string,
  event: WebhookEventType,
  data: Record<string, unknown>
): Promise<void> {
  const endpoints = await prisma.webhookEndpoint.findMany({
    where: {
      tenantId,
      isActive: true,
      events: { has: event },
    },
    select: {
      id: true,
      url: true,
      secret: true,
    },
  });

  if (endpoints.length === 0) return;

  const envelope = buildEnvelope(tenantId, event, data);

  await Promise.all(
    endpoints.map((endpoint) => deliverToEndpoint(tenantId, endpoint, envelope))
  );
}

/** Fire-and-forget webhook delivery — never blocks API callers. */
export function queueWebhookEvent(
  tenantId: string,
  event: WebhookEventType,
  data: Record<string, unknown>
): void {
  void deliverWebhookEvent(tenantId, event, data).catch((error) => {
    console.error(
      "[webhook:deliver]",
      event,
      error instanceof Error ? error.message : error
    );
  });
}

export async function sendTestWebhook(
  tenantId: string,
  endpointId: string
): Promise<{ success: boolean; statusCode: number | null; errorMessage: string | null }> {
  const endpoint = await prisma.webhookEndpoint.findFirst({
    where: { id: endpointId, tenantId, isActive: true },
    select: { id: true, url: true, secret: true },
  });

  if (!endpoint) {
    throw new Error("Webhook endpoint not found.");
  }

  const envelope = buildEnvelope(tenantId, "employee.created", {
    test: true,
    message: "OLOG webhook test delivery",
  });

  const success = await deliverToEndpoint(tenantId, endpoint, envelope);

  const delivery = await prisma.webhookDelivery.findFirst({
    where: { tenantId, endpointId: endpoint.id },
    orderBy: { createdAt: "desc" },
    select: { statusCode: true, errorMessage: true, success: true },
  });

  return {
    success: delivery?.success ?? success,
    statusCode: delivery?.statusCode ?? null,
    errorMessage: delivery?.errorMessage ?? null,
  };
}
