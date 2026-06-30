import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { getUserSecuritySettings } from "@/lib/auth/security";

export async function GET() {
  try {
    const session = await requireApiSession();
    const security = await getUserSecuritySettings(session.user.id);
    return jsonOk({ security });
  } catch (error) {
    return handleApiError(error);
  }
}
