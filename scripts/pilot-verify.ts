import { config } from "dotenv";
import { resolve } from "node:path";
import { collectProductionEnvErrors } from "../src/lib/env/validate-production";
import { collectProductionDatabaseErrors } from "../src/lib/database/verify-production-clean";

config({ path: resolve(".env.pilot"), override: true });

async function main(): Promise<void> {
  const envErrors = collectProductionEnvErrors();
  if (envErrors.length > 0) {
    console.error("Pilot environment validation failed:");
    for (const error of envErrors) {
      console.error(`  - ${error}`);
    }
    process.exit(1);
  }
  console.info("Pilot environment validation passed.");

  const dbErrors = await collectProductionDatabaseErrors();
  if (dbErrors.length > 0) {
    console.error("Pilot database verification failed:");
    for (const error of dbErrors) {
      console.error(`  - ${error}`);
    }
    process.exit(1);
  }
  console.info("Pilot database verification passed (no demo fixtures).");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
