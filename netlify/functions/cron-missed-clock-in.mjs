import { invokeCron } from "../lib/invoke-cron.mjs";

export default async () => invokeCron("missed-clock-in");

export const config = {
  schedule: "*/10 * * * *",
};
