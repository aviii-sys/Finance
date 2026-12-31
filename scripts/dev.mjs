import { spawn } from "node:child_process";
if (process.loadEnvFile && (await import("node:fs")).existsSync(".env.local"))
  process.loadEnvFile(".env.local");
const servers = [
  spawn(".venv/bin/python", ["api/valuation.py"], { stdio: "inherit" }),
  spawn(
    "node",
    ["node_modules/next/dist/bin/next", "dev", "--webpack", "-H", "127.0.0.1"],
    { stdio: "inherit" },
  ),
];
const stop = () => servers.forEach((p) => p.kill());
for (const p of servers) p.once("exit", stop);
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
