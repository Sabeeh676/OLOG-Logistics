import { handleApiError } from "@/lib/api/errors";
import { jsonCreated } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { beginMfaSetup } from "@/lib/auth/mfa";

export async function POST() {
  try {
    const session = await requireApiSession();
    const setup = await beginMfaSetup(session.user.id, session.user.email);

    return jsonCreated({
      otpauthUri: setup.otpauthUri,
      qrCodeDataUrl: setup.qrCodeDataUrl,
      secret: setup.secret,
      message: "Scan the QR code, then confirm with a 6-digit code.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
