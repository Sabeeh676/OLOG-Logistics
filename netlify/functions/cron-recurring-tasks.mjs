import { invokeCron } from "../lib/invoke-cron.mjs";

export default async () => invokeCron("recurring-tasks");

export const config = {
  schedule: "0 * * * *",
};
