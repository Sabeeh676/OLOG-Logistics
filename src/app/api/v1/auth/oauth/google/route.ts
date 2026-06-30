import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api/errors";
import { buildGoogleAuthorizeUrl } from "@/lib/auth/oauth/service";
import { createOAuthState } from "@/lib/auth/oauth/state";
import { isOAuthProviderConfigured } from "@/lib/auth/oauth/config";

export async function GET(request: Request) {
  try {
    if (!isOAuthProviderConfigured("google")) {
      return NextResponse.json(
        { error: "Google sign-in is not configured." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const redirect = searchParams.get("redirect") ?? "/dashboard";
    const platform = searchParams.get("platform") === "mobile" ? "mobile" : "web";
    const state = await createOAuthState({ provider: "google", redirect, platform });
    const url = buildGoogleAuthorizeUrl(state);

    return NextResponse.redirect(url);
  } catch (error) {
    return handleApiError(error);
  }
}
