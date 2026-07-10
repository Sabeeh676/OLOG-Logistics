import { invokeCron } from "./lib/invoke-cron.mjs";

export default async () => {
  await invokeCron("license-compliance");
};

export const config = {
  schedule: "0 0 * * *",
};
