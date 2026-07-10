import { invokeCron } from "./lib/invoke-cron.mjs";

export default async () => {
  await invokeCron("vehicle-maintenance");
};

export const config = {
  schedule: "0 2 * * *",
};
