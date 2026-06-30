import "dotenv/config";
import { runArisePoll } from "../lib/imap";

async function main() {
  console.log("Processing arise requests...");
  await runArisePoll();
  console.log("Done.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
