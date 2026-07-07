import { spawnSync } from "node:child_process";

process.env.NODE_ENV = "production";

const result = spawnSync("npx", ["next", "build", "--webpack"], {
  stdio: "inherit",
  shell: true,
  env: process.env,
});

process.exit(result.status ?? 1);
