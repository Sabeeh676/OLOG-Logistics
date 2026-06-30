import "dotenv/config";
import {
  collectProductionEnvErrors,
  logProductionValidationWarnings,
} from "../src/lib/env/validate-production";
import { isProductionDeploy } from "../src/lib/env/production";

function main(): void {
  if (!isProductionDeploy()) {
    console.info(
      "IS_PRODUCTION is not enabled — skipping production validation (development mode)."
    );
    process.exit(0);
  }

  const errors = collectProductionEnvErrors();
  if (errors.length > 0) {
    logProductionValidationWarnings();
    process.exit(1);
  }

  console.info("Production environment validation passed.");
  process.exit(0);
}

main();
