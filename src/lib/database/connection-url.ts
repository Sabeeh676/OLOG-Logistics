/**
 * Resolves a connection string usable by node-postgres.
 * Prisma CLI accepts `prisma+postgres://` URLs; the pg driver does not.
 *
 * Netlify / serverless: set DATABASE_URL to Neon's **pooled** connection
 * (host contains `-pooler`) and DIRECT_DATABASE_URL to the unpooled URL for
 * migrations / `prisma db push` only.
 */
function decodePrismaPostgresApiKey(apiKey: string): string | null {
  try {
    const normalized = apiKey.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const payload = JSON.parse(Buffer.from(padded, "base64").toString("utf8")) as {
      databaseUrl?: string;
    };
    return typeof payload.databaseUrl === "string" ? payload.databaseUrl : null;
  } catch {
    return null;
  }
}

function decodePrismaPostgresUrl(url: string): string | null {
  if (!url.startsWith("prisma+postgres://")) {
    return null;
  }

  const parsed = new URL(url);
  const apiKey = parsed.searchParams.get("api_key");
  if (!apiKey) {
    return null;
  }

  return decodePrismaPostgresApiKey(apiKey);
}

function normalizePostgresUrl(url: string): string {
  if (url.startsWith("postgresql://") || url.startsWith("postgres://")) {
    return url;
  }

  if (url.startsWith("prisma+postgres://")) {
    const decoded = decodePrismaPostgresUrl(url);
    if (decoded) {
      return decoded;
    }

    throw new Error(
      "Could not resolve prisma+postgres DATABASE_URL. " +
        "Run `npx prisma dev`, or set DATABASE_URL to a postgresql:// connection string."
    );
  }

  return url;
}

/** Runtime app queries — prefer pooled DATABASE_URL on Neon/serverless. */
export function resolvePgConnectionString(): string {
  const url = process.env.DATABASE_URL?.trim();
  const direct = process.env.DIRECT_DATABASE_URL?.trim();

  if (url) {
    return normalizePostgresUrl(url);
  }

  if (direct) {
    return normalizePostgresUrl(direct);
  }

  throw new Error(
    "DATABASE_URL is not set. Copy .env.example and start Postgres: docker compose up -d postgres"
  );
}

/**
 * Prisma CLI / migrations — prefer DIRECT_DATABASE_URL (unpooled Neon)
 * so schema sync does not go through PgBouncer.
 * Returns undefined when no URL is configured (e.g. prisma generate without .env).
 */
export function resolvePrismaCliConnectionString(): string | undefined {
  const direct = process.env.DIRECT_DATABASE_URL?.trim();
  if (direct) {
    return normalizePostgresUrl(direct);
  }

  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    return normalizePostgresUrl(url);
  }

  return undefined;
}

/** True when running on common serverless hosts. */
export function isServerlessRuntime(): boolean {
  return (
    process.env.NETLIFY === "true" ||
    process.env.VERCEL === "1" ||
    Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
  );
}

/**
 * Keep serverless pools small — many cold instances × max:10 exhausts Neon.
 * Override with PG_POOL_MAX (1–20).
 */
export function resolvePgPoolMax(): number {
  const fromEnv = Number(process.env.PG_POOL_MAX);
  if (Number.isFinite(fromEnv) && fromEnv >= 1 && fromEnv <= 20) {
    return Math.floor(fromEnv);
  }

  if (isServerlessRuntime()) {
    return 2;
  }

  return 10;
}
