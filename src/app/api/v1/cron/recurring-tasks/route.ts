import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { assertCronAuthorized } from "@/lib/cron/authorize";
import { spawnDueRecurringTaskInstances } from "@/lib/tasks/recurrence";

export async function GET(request: Request) {
  try {
    assertCronAuthorized(request);

    const result = await spawnDueRecurringTaskInstances();

    return jsonOk({
      ...result,
      message: `Recurring task scan complete. Created ${result.instancesCreated} instance(s).`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  return GET(request);
}
