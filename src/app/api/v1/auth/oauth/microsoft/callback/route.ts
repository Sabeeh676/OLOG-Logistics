import { handleOAuthCallback } from "@/lib/auth/oauth/callback";

export async function GET(request: Request) {
  return handleOAuthCallback(request, "microsoft");
}
