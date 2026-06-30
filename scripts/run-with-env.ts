import { config } from "dotenv";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const envFile = process.argv[2];
const command = process.argv.slice(3);

if (!envFile || command.length === 0) {
  console.error(
    "Usage: npx tsx scripts/run-with-env.ts <env-file> <command> [args...]"
  );
  process.exit(1);
}

const loaded = config({ path: resolve(envFile), override: true });
if (loaded.error) {
  console.error(`Failed to load ${envFile}:`, loaded.error.message);
  process.exit(1);
}

const [bin, ...args] = command;
const result = spawnSync(bin, args, {
  stdio: "inherit",
  shell: true,
  env: process.env,
});

process.exit(result.status ?? 1);
