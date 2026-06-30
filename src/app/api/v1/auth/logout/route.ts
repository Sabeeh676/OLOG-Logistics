import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { clearSessionCookies } from "@/lib/auth/session";

export async function POST() {
  try {
    await clearSessionCookies();
    return jsonOk({ message: "Logged out successfully" });
  } catch (error) {
    return handleApiError(error);
  }
}
