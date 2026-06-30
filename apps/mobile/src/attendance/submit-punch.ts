import { ApiRequestError, apiRequest } from "@/api/client";
import { syncLiveLocationTracking } from "@/location/tracking";
import { toIsoTimestamp } from "@/utils/dates";
import {
  enqueuePunch,
  newQueuedPunchId,
  removeQueuedPunch,
  type QueuedPunchType,
} from "@/attendance/punch-queue";

export type SubmitPunchInput = {
  token: string;
  tenantId: string;
  type: QueuedPunchType;
  shiftId?: string;
  latitude?: number;
  longitude?: number;
  punchedAt?: string;
  clientRequestId?: string;
};

export type SubmitPunchResult = {
  queued: boolean;
  message: string;
};

const ENDPOINTS: Record<QueuedPunchType, string> = {
  CLOCK_IN: "/api/v1/attendance/clock-in",
  CLOCK_OUT: "/api/v1/attendance/clock-out",
  BREAK_START: "/api/v1/attendance/break-start",
  BREAK_END: "/api/v1/attendance/break-end",
};

function isQueueableError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (error instanceof ApiRequestError) {
    if (error.code === "OUT_OF_BOUNDS") return false;
    if (error.status >= 500 || error.status === 408) return true;
    return false;
  }
  if (error instanceof Error) {
    return (
      error.message.includes("Invalid response") ||
      error.message.includes("Network request failed") ||
      error.message.includes("Failed to fetch")
    );
  }
  return false;
}

function buildBody(input: SubmitPunchInput, clientRequestId: string) {
  const body: Record<string, string | number> = {
    timestamp: input.punchedAt ?? toIsoTimestamp(),
    clientRequestId,
  };

  if (input.shiftId) body.shiftId = input.shiftId;
  if (input.latitude != null) body.latitude = input.latitude;
  if (input.longitude != null) body.longitude = input.longitude;

  return body;
}

async function syncTrackingAfterPunch(
  type: QueuedPunchType,
  token: string,
  tenantId: string,
  shiftId?: string
) {
  if (type === "CLOCK_IN") {
    await syncLiveLocationTracking({
      token,
      tenantId,
      status: "WORKING",
      shiftId: shiftId ?? null,
    });
    return;
  }

  if (type === "CLOCK_OUT") {
    await syncLiveLocationTracking({
      token,
      tenantId,
      status: "CLOCKED_OUT",
      shiftId: null,
    });
  }
}

export async function submitPunch(
  input: SubmitPunchInput
): Promise<SubmitPunchResult> {
  const clientRequestId = input.clientRequestId ?? newQueuedPunchId();
  const path = ENDPOINTS[input.type];

  try {
    const result = await apiRequest<{ message: string }>(path, {
      method: "POST",
      token: input.token,
      tenantId: input.tenantId,
      body: buildBody(input, clientRequestId),
    });

    try {
      await syncTrackingAfterPunch(
        input.type,
        input.token,
        input.tenantId,
        input.shiftId
      );
    } catch {
      // Punch was recorded; live tracking can recover on the next refresh.
    }

    return { queued: false, message: result.message };
  } catch (error) {
    if (!isQueueableError(error)) {
      throw error;
    }

    await enqueuePunch({
      id: clientRequestId,
      type: input.type,
      shiftId: input.shiftId,
      latitude: input.latitude,
      longitude: input.longitude,
      punchedAt: input.punchedAt ?? toIsoTimestamp(),
    });

    return {
      queued: true,
      message: "Saved offline — will sync when you're back online.",
    };
  }
}

export async function submitQueuedPunch(
  punch: {
    id: string;
    type: QueuedPunchType;
    shiftId?: string;
    latitude?: number;
    longitude?: number;
    punchedAt: string;
  },
  token: string,
  tenantId: string
): Promise<void> {
  const path = ENDPOINTS[punch.type];
  const result = await apiRequest<{ message: string }>(path, {
    method: "POST",
    token,
    tenantId,
    body: buildBody(
      {
        token,
        tenantId,
        type: punch.type,
        shiftId: punch.shiftId,
        latitude: punch.latitude,
        longitude: punch.longitude,
        punchedAt: punch.punchedAt,
      },
      punch.id
    ),
  });

  await removeQueuedPunch(punch.id);
  await syncTrackingAfterPunch(punch.type, token, tenantId, punch.shiftId);
  void result;
}
