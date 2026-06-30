/** Demo tenant slugs created by `prisma/seed.ts` — must not exist in production. */
export const DEMO_TENANT_SLUGS = ["olog-demo", "acme-freight"] as const;

/** Demo tenant display names from the local seed script. */
export const DEMO_TENANT_NAMES = ["OLOG Demo Logistics", "Acme Freight Co."] as const;

/** Portal accounts provisioned by `prisma/seed.ts` — must not exist in production. */
export const DEMO_USER_EMAILS = [
  "sysadmin@olog.com",
  "admin@olog-demo.com",
  "supervisor@olog-demo.com",
  "driver@olog-demo.com",
] as const;
