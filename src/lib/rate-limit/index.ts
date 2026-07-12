export {
  getAuthBackoffConfig,
  getClassLimits,
  isRateLimitEnabled,
  type AuthBackoffConfig,
  type ClassLimitConfig,
  type RateLimitClass,
} from "@/lib/rate-limit/config";
export {
  assertAuthBackoffAllowed,
  clearAuthFailures,
  recordAuthFailure,
} from "@/lib/rate-limit/auth-backoff";
export {
  classifyApiPath,
  isRateLimitExempt,
} from "@/lib/rate-limit/classify";
export { getClientIp, getClientIpFromHeaders } from "@/lib/rate-limit/client-ip";
export {
  enforceMiddlewareRateLimit,
  evaluateApiRateLimit,
  rateLimitedJsonResponse,
  rateLimitHeaders,
} from "@/lib/rate-limit/enforce";
