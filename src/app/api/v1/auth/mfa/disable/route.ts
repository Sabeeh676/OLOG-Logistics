import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { disableMfa } from "@/lib/auth/mfa";
import { mfaDisableSchema } from "@/lib/validations/auth";

export async function POST(request: Request) {
  try {
    const session = await requireApiSession();
    const body = mfaDisableSchema.parse(await request.json());
    const security = await disableMfa(session.user.id, body);

    return jsonOk({
      security,
      message: "Multi-factor authentication has been disabled.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
