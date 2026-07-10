import { invokeCron } from "./lib/invoke-cron.mjs";

export default async () => {
  await invokeCron("recurring-tasks");
};

export const config = {
  schedule: "0 * * * *",
};
