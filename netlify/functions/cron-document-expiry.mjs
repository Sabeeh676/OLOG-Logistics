import { invokeCron } from "./lib/invoke-cron.mjs";

export default async () => {
  await invokeCron("document-expiry");
};

export const config = {
  schedule: "0 1 * * *",
};
