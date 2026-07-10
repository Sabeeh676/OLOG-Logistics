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

function run(command: string, args: string[]): boolean {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: true,
    env: process.env,
  });

  if (result.status !== 0) {
    console.error(
      `[netlify:init] Command failed (exit ${result.status ?? "unknown"}): ${command} ${args.join(" ")}`
    );
    return false;
  }

  return true;
}

function main(): void {
  if (!shouldRun()) {
    return;
  }

  // Schema sync should use Neon's unpooled (direct) URL when available.
  if (process.env.DIRECT_DATABASE_URL?.trim()) {
    process.env.DATABASE_URL = process.env.DIRECT_DATABASE_URL.trim();
    console.log("[netlify:init] Using DIRECT_DATABASE_URL for schema sync.");
  }

  console.log("[netlify:init] Syncing Prisma schema to database...");
  const dbPushOk = run("npx", ["prisma", "db", "push", "--accept-data-loss"]);
  if (!dbPushOk) {
    console.warn(
      "[netlify:init] prisma db push failed — app will still deploy; tables are created at runtime on first use."
    );
  }

  console.log("[netlify:init] Ensuring security profile tables...");
  const schemaOk = run("npx", ["tsx", "scripts/ensure-security-profiles-schema.ts"]);
  if (!schemaOk) {
    console.warn(
      "[netlify:init] security profile DDL failed — app will still deploy; retried at runtime."
    );
  }

  const email = process.env.BOOTSTRAP_SYSTEM_ADMIN_EMAIL?.trim();
  if (!email) {
    console.log(
      "[netlify:init] Schema step finished. Set BOOTSTRAP_SYSTEM_ADMIN_EMAIL (+ first/last name) in Netlify to bootstrap a system admin."
    );
    return;
  }

  if (!process.env.BOOTSTRAP_SYSTEM_ADMIN_FIRST_NAME?.trim()) {
    console.warn(
      "[netlify:init] Skip bootstrap: BOOTSTRAP_SYSTEM_ADMIN_FIRST_NAME is not set."
    );
    return;
  }

  if (!process.env.BOOTSTRAP_SYSTEM_ADMIN_LAST_NAME?.trim()) {
    console.warn(
      "[netlify:init] Skip bootstrap: BOOTSTRAP_SYSTEM_ADMIN_LAST_NAME is not set."
    );
    return;
  }

  console.log("[netlify:init] Bootstrapping platform system administrator...");
  if (!run("npm", ["run", "db:bootstrap-admin"])) {
    console.warn(
      "[netlify:init] Bootstrap admin failed — app will still deploy. Run db:bootstrap-admin manually if needed."
    );
    return;
  }

  console.log(
    "[netlify:init] Done. Copy the Activation URL from the log above, then open /login on your site."
  );
}

main();
