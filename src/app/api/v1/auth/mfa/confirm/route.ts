import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { confirmMfaSetup } from "@/lib/auth/mfa";
import { mfaCodeSchema } from "@/lib/validations/auth";

export async function POST(request: Request) {
  try {
    const session = await requireApiSession();
    const body = mfaCodeSchema.parse(await request.json());
    const result = await confirmMfaSetup(session.user.id, body.code);

    return jsonOk({
      security: result.security,
      backupCodes: result.backupCodes,
      message: "Multi-factor authentication is now enabled.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
