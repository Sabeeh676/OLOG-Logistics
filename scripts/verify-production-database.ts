import "dotenv/config";
import {
  assertProductionDatabaseClean,
  collectProductionDatabaseErrors,
} from "../src/lib/database/verify-production-clean";
import { isProductionDeploy } from "../src/lib/env/production";

async function main(): Promise<void> {
  if (!isProductionDeploy()) {
    console.info(
      "IS_PRODUCTION is not enabled — skipping production database verification."
    );
    process.exit(0);
  }

  const errors = await collectProductionDatabaseErrors();
  if (errors.length > 0) {
    console.error("Production database verification failed:");
    for (const error of errors) {
      console.error(`  - ${error}`);
    }
    process.exit(1);
  }

  console.info("Production database verification passed (no demo fixtures detected).");
  process.exit(0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
