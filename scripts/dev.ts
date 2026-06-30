import "dotenv/config";
import { spawn } from "child_process";
import path from "path";
import { startImapWatcher } from "../lib/imap-watcher";

const projectRoot = path.resolve(__dirname, "..");

console.log("Starting Next.js + IMAP watcher...");

startImapWatcher().catch((err) => {
  console.error("[watcher] Failed to start:", err);
});

const next = spawn("npx", ["next", "dev", "-p", "3000"], {
  cwd: projectRoot,
  stdio: "inherit",
  env: process.env,
  shell: true,
});

function shutdown() {
  next.kill("SIGTERM");
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

next.on("exit", (code) => {
  process.exit(code ?? 0);
});
