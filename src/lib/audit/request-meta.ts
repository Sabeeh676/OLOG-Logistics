const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type RequestAuditMeta = {
  ipAddress: string | null;
  userAgent: string | null;
  /** Combined IP and device string stored on audit rows. */
  ipAndDevice: string | null;
};

function firstForwardedIp(value: string | null): string | null {
  if (!value) return null;
  const ip = value.split(",")[0]?.trim();
  return ip || null;
}

export function getRequestAuditMeta(request: Request): RequestAuditMeta {
  const ipAddress =
    firstForwardedIp(request.headers.get("x-forwarded-for")) ??
    firstForwardedIp(request.headers.get("x-real-ip")) ??
    firstForwardedIp(request.headers.get("cf-connecting-ip"));

  const userAgent = request.headers.get("user-agent")?.trim() || null;

  const ipAndDevice =
    ipAddress && userAgent
      ? `${ipAddress} | ${userAgent.slice(0, 240)}`
      : ipAddress ?? userAgent?.slice(0, 280) ?? null;

  return { ipAddress, userAgent, ipAndDevice };
}

export function isValidTenantId(tenantId: string): boolean {
  return UUID_RE.test(tenantId);
}
