export const WEBHOOK_EVENTS = [
  "employee.created",
  "shift.created",
  "punch.recorded",
  "leave.approved",
  "timesheet.approved",
] as const;

export type WebhookEventType = (typeof WEBHOOK_EVENTS)[number];

export const WEBHOOK_EVENT_LABELS: Record<WebhookEventType, string> = {
  "employee.created": "Employee created",
  "shift.created": "Shift created",
  "punch.recorded": "Time punch recorded",
  "leave.approved": "Leave request approved",
  "timesheet.approved": "Timesheet approved",
};

export type WebhookEndpointRecord = {
  id: string;
  tenantId: string;
  name: string;
  url: string;
  secretPreview: string;
  events: WebhookEventType[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type WebhookDeliveryRecord = {
  id: string;
  tenantId: string;
  endpointId: string;
  event: string;
  payload: unknown;
  statusCode: number | null;
  success: boolean;
  errorMessage: string | null;
  durationMs: number | null;
  createdAt: string;
};

export type WebhookEnvelope<TData extends Record<string, unknown>> = {
  id: string;
  event: WebhookEventType;
  createdAt: string;
  tenantId: string;
  data: TData;
};

export function serializeWebhookEndpoint(row: {
  id: string;
  tenantId: string;
  name: string;
  url: string;
  secret: string;
  events: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): WebhookEndpointRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    url: row.url,
    secretPreview: maskWebhookSecret(row.secret),
    events: row.events.filter((event): event is WebhookEventType =>
      WEBHOOK_EVENTS.includes(event as WebhookEventType)
    ),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeWebhookDelivery(row: {
  id: string;
  tenantId: string;
  endpointId: string;
  event: string;
  payload: unknown;
  statusCode: number | null;
  success: boolean;
  errorMessage: string | null;
  durationMs: number | null;
  createdAt: Date;
}): WebhookDeliveryRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    endpointId: row.endpointId,
    event: row.event,
    payload: row.payload,
    statusCode: row.statusCode,
    success: row.success,
    errorMessage: row.errorMessage,
    durationMs: row.durationMs,
    createdAt: row.createdAt.toISOString(),
  };
}

export function maskWebhookSecret(secret: string): string {
  if (secret.length <= 8) return "••••••••";
  return `whsec_••••${secret.slice(-4)}`;
}
