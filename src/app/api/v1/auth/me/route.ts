import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { getSessionForApi } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";

export async function GET() {
  try {
    const session = await getSessionForApi();

    if (!session) {
      throw new ApiError(401, "Not authenticated");
    }

    const user = await enrichSessionUser(session.user);

    return jsonOk({
      user,
      expiresAt: session.expiresAt,
      lastActivityAt: session.lastActivityAt,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
