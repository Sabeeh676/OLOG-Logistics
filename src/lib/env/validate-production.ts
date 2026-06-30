import { isPilotMode, isProductionDeploy } from "@/lib/env/production";

export type ProductionValidationOptions = {
  /** When true, throws on failure (server boot). When false, returns error list. */
  exitOnFailure?: boolean;
};

const INSECURE_SECRET_PATTERNS = [
  /^change-me/i,
  /^replace-me/i,
  /^your[-_]?secret/i,
  /^test$/i,
  /^secret$/i,
];

function isUnset(value: string | undefined): boolean {
  return !value || value.trim().length === 0;
}

function isInsecureSecret(value: string): boolean {
  const normalized = value.trim();
  if (normalized.length < 32) {
    return true;
  }

  return INSECURE_SECRET_PATTERNS.some((pattern) => pattern.test(normalized));
}

function isLocalAppUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname.endsWith(".local")
    );
  } catch {
    return true;
  }
}

/**
 * Validates required production configuration when IS_PRODUCTION=true.
 * Returns a list of human-readable errors (empty when valid).
 */
export function collectProductionEnvErrors(): string[] {
  if (!isProductionDeploy()) {
    return [];
  }

  const errors: string[] = [];

  if (process.env.IS_PRODUCTION !== "true") {
    errors.push(
      "IS_PRODUCTION must be set to true for production deployments."
    );
  }

  if (
    process.env.IS_PRODUCTION === "true" &&
    process.env.NEXT_PUBLIC_IS_PRODUCTION !== "true"
  ) {
    errors.push(
      "NEXT_PUBLIC_IS_PRODUCTION must be true when IS_PRODUCTION=true so client bundles hide dev helpers."
    );
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (isUnset(databaseUrl)) {
    errors.push("DATABASE_URL is required in production.");
  }

  const jwtSecret = process.env.JWT_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (isUnset(jwtSecret)) {
    errors.push(
      "JWT_SECRET (or NEXTAUTH_SECRET) is required in production to sign session tokens."
    );
  } else if (isInsecureSecret(jwtSecret!)) {
    errors.push(
      "JWT_SECRET is too weak for production. Use at least 32 random characters."
    );
  }

  const cronSecret = process.env.CRON_SECRET;
  if (isUnset(cronSecret)) {
    errors.push("CRON_SECRET is required in production to protect cron endpoints.");
  } else if (isInsecureSecret(cronSecret!)) {
    errors.push(
      "CRON_SECRET is too weak for production. Use at least 32 random characters."
    );
  }

  const appUrl = process.env.APP_URL;
  if (isUnset(appUrl)) {
    errors.push(
      "APP_URL is required in production (used in invite and activation email links)."
    );
  } else if (isPilotMode()) {
    try {
      const parsed = new URL(appUrl!);
      const host = parsed.hostname;
      if (
        host !== "localhost" &&
        host !== "127.0.0.1" &&
        !host.endsWith(".local")
      ) {
        errors.push(
          `PILOT_MODE APP_URL should be localhost for local pilot testing, not "${appUrl}".`
        );
      }
    } catch {
      errors.push(`APP_URL is not a valid URL: "${appUrl}".`);
    }
  } else if (isLocalAppUrl(appUrl!)) {
    errors.push(
      `APP_URL must be your public production domain, not "${appUrl}".`
    );
  } else if (!appUrl!.startsWith("https://")) {
    errors.push(
      "APP_URL should use https:// in production so activation links are secure."
    );
  }

  const emailEnabled = process.env.EMAIL_ENABLED === "true";
  if (emailEnabled) {
    if (isUnset(process.env.SMTP_HOST)) {
      errors.push("SMTP_HOST is required when EMAIL_ENABLED=true.");
    }
    if (isUnset(process.env.SMTP_PORT)) {
      errors.push("SMTP_PORT is required when EMAIL_ENABLED=true.");
    }
    if (isUnset(process.env.SMTP_USER)) {
      errors.push("SMTP_USER is required when EMAIL_ENABLED=true.");
    }
    if (isUnset(process.env.SMTP_PASS)) {
      errors.push("SMTP_PASS is required when EMAIL_ENABLED=true.");
    }
    if (
      isUnset(process.env.SMTP_FROM) &&
      isUnset(process.env.EMAIL_FROM)
    ) {
      errors.push(
        "SMTP_FROM (or EMAIL_FROM) is required when EMAIL_ENABLED=true."
      );
    }
  }

  if (process.env.ENABLE_MOCK_AUTH === "true") {
    errors.push("ENABLE_MOCK_AUTH must not be enabled in production.");
  }

  return errors;
}

export function validateProductionEnvironment(
  options: ProductionValidationOptions = {}
): void {
  const errors = collectProductionEnvErrors();
  if (errors.length === 0) {
    return;
  }

  const message = [
    "OLOG Logistics production environment validation failed:",
    ...errors.map((error) => `  - ${error}`),
  ].join("\n");

  if (options.exitOnFailure !== false) {
    throw new Error(message);
  }
}

export function logProductionValidationWarnings(): void {
  const errors = collectProductionEnvErrors();
  if (errors.length === 0) {
    console.info("[olog:production] Environment validation passed.");
    return;
  }

  console.error("[olog:production] Environment validation failed:");
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
}
