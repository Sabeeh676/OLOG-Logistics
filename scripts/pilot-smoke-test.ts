/**
 * Post-init checks for local production pilot (no demo accounts).
 * Run after: npm run pilot:init && npm run pilot:dev
 */
const API = process.env.API_URL ?? "http://localhost:3000";

async function check(label: string, fn: () => Promise<boolean>, detail?: string) {
  const ok = await fn();
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) process.exitCode = 1;
}

async function main() {
  console.log(`\nPilot smoke test → ${API}\n`);

  await check("Health endpoint", async () => {
    const res = await fetch(`${API}/api/v1/health`);
    return res.ok;
  });

  await check("Auth roles disabled in production", async () => {
    const res = await fetch(`${API}/api/v1/auth/roles`);
    return res.status === 404;
  });

  await check("Login page hides demo accounts", async () => {
    const res = await fetch(`${API}/login`);
    const html = await res.text();
    return (
      !html.includes("driver@olog-demo.com") &&
      !html.includes("Seeded accounts")
    );
  });

  await check("Seed script blocked", async () => {
    const { spawnSync } = await import("node:child_process");
    const result = spawnSync(
      "npx",
      ["tsx", "scripts/run-with-env.ts", ".env.pilot", "npx", "tsx", "prisma/seed.ts"],
      { shell: true, encoding: "utf8" }
    );
    return result.status !== 0;
  }, "exits non-zero when IS_PRODUCTION=true");

  console.log(
    process.exitCode
      ? "\nPilot smoke test finished with failures.\n"
      : "\nPilot smoke checks passed.\n"
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
