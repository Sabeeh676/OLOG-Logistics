import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import {
  FORGOT_PASSWORD_SUCCESS_MESSAGE,
  requestForgotPasswordReset,
} from "@/lib/auth/forgot-password";
import { ensureAuthSchema } from "@/lib/db/ensure-auth-schema";
import { resolvePublicAppUrl } from "@/lib/http/public-origin";
import { forgotPasswordSchema } from "@/lib/validations/auth";
import { handleOptionsRequest } from "@/lib/api/handle-options";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

/** Self-service password reset — sends a temporary password by SMS or email. */
export async function POST(request: Request) {
  try {
    await ensureAuthSchema();
    const body = forgotPasswordSchema.parse(await request.json());

    await requestForgotPasswordReset({
      email: body.email,
      delivery: body.delivery,
      appBaseUrl: resolvePublicAppUrl(request),
    });

    return jsonOk({
      message: FORGOT_PASSWORD_SUCCESS_MESSAGE,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
