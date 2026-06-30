/**
 * Resolves a connection string usable by node-postgres.
 * Prisma CLI accepts `prisma+postgres://` URLs; the pg driver does not.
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

export function resolvePgConnectionString(): string {
  const url = process.env.DATABASE_URL?.trim();
  const direct = process.env.DIRECT_DATABASE_URL?.trim();

  if (url?.startsWith("postgresql://") || url?.startsWith("postgres://")) {
    return url;
  }

  if (url?.startsWith("prisma+postgres://")) {
    const decoded = decodePrismaPostgresUrl(url);
    if (decoded) {
      return decoded;
    }

    throw new Error(
      "Could not resolve prisma+postgres DATABASE_URL. " +
        "Run `npx prisma dev`, or set DATABASE_URL to a postgresql:// connection string."
    );
  }

  if (direct) {
    return direct;
  }

  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example and start Postgres: docker compose up -d postgres"
    );
  }

  return url;
}
