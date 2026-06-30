import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";
import {
  generateWebhookSecret,
  signWebhookPayload,
} from "@/lib/webhooks/sign";
import {
  serializeWebhookDelivery,
  serializeWebhookEndpoint,
  WEBHOOK_EVENTS,
  type WebhookDeliveryRecord,
  type WebhookEndpointRecord,
  type WebhookEventType,
} from "@/lib/webhooks/types";

function assertValidWebhookUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ApiError(400, "Enter a valid webhook URL.");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new ApiError(400, "Webhook URL must use http or https.");
  }

  if (env.isProductionDeploy && parsed.protocol !== "https:") {
    throw new ApiError(400, "Production webhook URLs must use https.");
  }
}

function normalizeEvents(events: string[]): WebhookEventType[] {
  const unique = [...new Set(events)];
  const invalid = unique.filter(
    (event) => !WEBHOOK_EVENTS.includes(event as WebhookEventType)
  );

  if (invalid.length > 0) {
    throw new ApiError(400, `Unsupported webhook events: ${invalid.join(", ")}`);
  }

  if (unique.length === 0) {
    throw new ApiError(400, "Select at least one webhook event.");
  }

  return unique as WebhookEventType[];
}

export async function listWebhookEndpoints(
  tenantId: string
): Promise<WebhookEndpointRecord[]> {
  const rows = await withPrismaRetry(() =>
    prisma.webhookEndpoint.findMany({
      where: { tenantId },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    })
  );

  return rows.map(serializeWebhookEndpoint);
}

export async function createWebhookEndpoint(
  tenantId: string,
  input: {
    name: string;
    url: string;
    events: string[];
    isActive?: boolean;
  }
): Promise<{ endpoint: WebhookEndpointRecord; secret: string }> {
  assertValidWebhookUrl(input.url);
  const events = normalizeEvents(input.events);
  const secret = generateWebhookSecret();

  const row = await withPrismaRetry(() =>
    prisma.webhookEndpoint.create({
      data: withTenant(tenantId, {
        name: input.name.trim(),
        url: input.url.trim(),
        secret,
        events,
        isActive: input.isActive ?? true,
      }),
    })
  );

  return {
    endpoint: serializeWebhookEndpoint(row),
    secret,
  };
}

export async function updateWebhookEndpoint(
  tenantId: string,
  endpointId: string,
  input: {
    name?: string;
    url?: string;
    events?: string[];
    isActive?: boolean;
  }
): Promise<WebhookEndpointRecord> {
  const existing = await prisma.webhookEndpoint.findFirst({
    where: { id: endpointId, tenantId },
  });

  if (!existing) {
    throw new ApiError(404, "Webhook endpoint not found.");
  }

  if (input.url) {
    assertValidWebhookUrl(input.url);
  }

  const row = await withPrismaRetry(() =>
    prisma.webhookEndpoint.update({
      where: { id: endpointId },
      data: {
        name: input.name?.trim(),
        url: input.url?.trim(),
        events: input.events ? normalizeEvents(input.events) : undefined,
        isActive: input.isActive,
      },
    })
  );

  return serializeWebhookEndpoint(row);
}

export async function deleteWebhookEndpoint(
  tenantId: string,
  endpointId: string
): Promise<void> {
  const existing = await prisma.webhookEndpoint.findFirst({
    where: { id: endpointId, tenantId },
    select: { id: true },
  });

  if (!existing) {
    throw new ApiError(404, "Webhook endpoint not found.");
  }

  await withPrismaRetry(() =>
    prisma.webhookEndpoint.delete({
      where: { id: endpointId },
    })
  );
}

export async function listWebhookDeliveries(
  tenantId: string,
  options?: { endpointId?: string; limit?: number }
): Promise<WebhookDeliveryRecord[]> {
  const rows = await withPrismaRetry(() =>
    prisma.webhookDelivery.findMany({
      where: {
        tenantId,
        endpointId: options?.endpointId,
      },
      orderBy: { createdAt: "desc" },
      take: Math.min(options?.limit ?? 25, 100),
    })
  );

  return rows.map(serializeWebhookDelivery);
}

export function buildWebhookSignatureExample(
  secret: string,
  body: string,
  timestamp = Math.floor(Date.now() / 1000).toString()
): string {
  return signWebhookPayload(secret, timestamp, body);
}
