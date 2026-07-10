import { invokeCron } from "../lib/invoke-cron.mjs";

export default async () => invokeCron("license-compliance");

export const config = {
  schedule: "0 0 * * *",
};
