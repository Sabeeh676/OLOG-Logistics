type ExpoPushMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  sound?: "default" | null;
};

type ExpoPushTicket = {
  status: "ok" | "error";
  id?: string;
  message?: string;
  details?: { error?: string };
};

/** Sends push notifications via the Expo Push API (best-effort, non-blocking). */
export async function sendExpoPushNotifications(
  messages: ExpoPushMessage[]
): Promise<void> {
  if (messages.length === 0) return;

  const chunks: ExpoPushMessage[][] = [];
  for (let i = 0; i < messages.length; i += 100) {
    chunks.push(messages.slice(i, i + 100));
  }

  for (const chunk of chunks) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chunk),
      });

      if (!response.ok) continue;

      const payload = (await response.json()) as { data?: ExpoPushTicket[] };
      const errors = payload.data?.filter((t) => t.status === "error") ?? [];
      if (errors.length > 0 && process.env.NODE_ENV !== "production") {
        console.warn("[push] Expo delivery errors:", errors.slice(0, 3));
      }
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[push] Expo request failed:", error);
      }
    }
  }
}
