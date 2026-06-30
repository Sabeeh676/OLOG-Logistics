import { NextResponse } from "next/server";
import { applyFullSessionToResponse, clearSessionOnResponse } from "@/lib/auth/session";
import type { SessionUser } from "@/lib/auth/types";

export function createLogoutResponse(): NextResponse {
  const response = NextResponse.json({
    success: true,
    data: { message: "Logged out successfully" },
  });
  clearSessionOnResponse(response);
  return response;
}

export async function createAuthenticatedJsonResponse<T extends Record<string, unknown>>(
  data: T,
  user: SessionUser,
  status = 200
): Promise<NextResponse> {
  const response = NextResponse.json({ success: true, data }, { status });
  await applyFullSessionToResponse(response, user);
  return response;
}
