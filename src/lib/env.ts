/**
 * Cloud-agnostic environment configuration.
 * All infrastructure values are sourced from process.env for Docker/AWS/Azure/GCP deployment.
 */

import { isProductionDeploy } from "@/lib/env/production";
import { resolveConfiguredAppUrl } from "@/lib/http/public-origin";

function required(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optional(key: string, fallback = ""): string {
  return process.env[key] ?? fallback;
}

export const env = {
  nodeEnv: optional("NODE_ENV", "development"),
  isProduction: process.env.NODE_ENV === "production",
  /** Explicit production deployment flag (also true when NODE_ENV=production). */
  isProductionDeploy: isProductionDeploy(),

  app: {
    name: optional("APP_NAME", "OLOG Logistics"),
    url: resolveConfiguredAppUrl(),
    port: Number(optional("PORT", "3000")),
  },

  database: {
    url: optional("DATABASE_URL"),
  },

  redis: {
    url: optional("REDIS_URL"),
  },

  socket: {
    path: optional("SOCKET_IO_PATH", "/api/socket"),
    corsOrigin: optional("SOCKET_CORS_ORIGIN", "http://localhost:3000"),
  },

  auth: {
    jwtSecret: optional("JWT_SECRET") || optional("NEXTAUTH_SECRET"),
    sessionTimeoutMinutes: Number(optional("SESSION_TIMEOUT_MINUTES", "480")),
    sessionIdleTimeoutMinutes: Number(
      optional("SESSION_IDLE_TIMEOUT_MINUTES", "120")
    ),
    /** Dev-only fallback to MOCK_USERS when DB auth fails (never enable in production). */
    allowMockLogin:
      optional("ENABLE_MOCK_AUTH", "false") === "true" &&
      !isProductionDeploy(),
  },

  storage: {
    provider: optional("STORAGE_PROVIDER", "local"),
    bucket: optional("STORAGE_BUCKET"),
    region: optional("STORAGE_REGION"),
  },

  email: {
    enabled: optional("EMAIL_ENABLED", "false") === "true",
    from:
      optional("SMTP_FROM") ||
      optional("EMAIL_FROM", "OLOG Logistics <noreply@olog.local>"),
    smtpHost: optional("SMTP_HOST", "localhost"),
    smtpPort: Number(optional("SMTP_PORT", "1025")),
    smtpSecure: optional("SMTP_SECURE", "false") === "true",
    smtpUser: optional("SMTP_USER"),
    smtpPass: optional("SMTP_PASS"),
  },

  sms: {
    enabled: optional("SMS_ENABLED", "false") === "true",
    twilioAccountSid: optional("TWILIO_ACCOUNT_SID"),
    twilioAuthToken: optional("TWILIO_AUTH_TOKEN"),
    twilioFromNumber: optional("TWILIO_FROM_NUMBER"),
  },

  cron: {
    secret: optional("CRON_SECRET"),
  },
} as const;

/** Validates critical env vars at runtime (e.g. API boot). */
export function assertDatabaseEnv(): void {
  required("DATABASE_URL");
}
