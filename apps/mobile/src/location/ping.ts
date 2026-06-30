import { API_URL } from "@/config";
import type { LocationSession } from "@/location/session-store";

type PingInput = {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
  shiftId?: string | null;
  recordedAt?: string;
};

export async function submitLocationPing(
  session: LocationSession,
  input: PingInput
): Promise<void> {
  const response = await fetch(`${API_URL}/api/v1/mobile/location`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.token}`,
      "x-tenant-id": session.tenantId,
    },
    body: JSON.stringify({
      latitude: input.latitude,
      longitude: input.longitude,
      accuracy: input.accuracy ?? undefined,
      heading: input.heading ?? undefined,
      speed: input.speed ?? undefined,
      shiftId: input.shiftId ?? session.shiftId ?? undefined,
      recordedAt: input.recordedAt,
    }),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(payload?.error ?? `Location ping failed (${response.status}).`);
  }
}
