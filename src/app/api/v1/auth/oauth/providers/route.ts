import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { listConfiguredOAuthProviders } from "@/lib/auth/oauth/config";

export async function GET() {
  try {
    const providers = listConfiguredOAuthProviders().filter(
      (provider) => provider.enabled
    );
    return jsonOk({ providers });
  } catch (error) {
    return handleApiError(error);
  }
}
