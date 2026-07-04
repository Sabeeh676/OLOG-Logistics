import { spawnSync } from "node:child_process";

function shouldRun(): boolean {
  if (!process.env.DATABASE_URL?.trim()) {
    console.log("[netlify:init] Skip: DATABASE_URL not set");
    return false;
  }

  if (process.env.NETLIFY !== "true" && process.env.OLOG_NETLIFY_INIT !== "1") {
    console.log("[netlify:init] Skip: not a Netlify build");
    return false;
  }

  return true;
}

function run(command: string, args: string[]): void {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: true,
    env: process.env,
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function main(): void {
  if (!shouldRun()) {
    return;
  }

  console.log("[netlify:init] Syncing Prisma schema to database...");
  run("npx", ["prisma", "db", "push", "--accept-data-loss"]);

  console.log("[netlify:init] Ensuring security profile tables...");
  run("npx", ["tsx", "scripts/ensure-security-profiles-schema.ts"]);

  const email = process.env.BOOTSTRAP_SYSTEM_ADMIN_EMAIL?.trim();
  if (!email) {
    console.log(
      "[netlify:init] Schema synced. Set BOOTSTRAP_SYSTEM_ADMIN_EMAIL (+ first/last name) in Netlify and redeploy to create the system admin."
    );
    return;
  }

  if (!process.env.BOOTSTRAP_SYSTEM_ADMIN_FIRST_NAME?.trim()) {
    console.error("[netlify:init] Missing BOOTSTRAP_SYSTEM_ADMIN_FIRST_NAME");
    process.exit(1);
  }

  if (!process.env.BOOTSTRAP_SYSTEM_ADMIN_LAST_NAME?.trim()) {
    console.error("[netlify:init] Missing BOOTSTRAP_SYSTEM_ADMIN_LAST_NAME");
    process.exit(1);
  }

  console.log("[netlify:init] Bootstrapping platform system administrator...");
  run("npm", ["run", "db:bootstrap-admin"]);
  console.log(
    "[netlify:init] Done. Copy the Activation URL from the log above, then open /login on your site."
  );
}

main();
