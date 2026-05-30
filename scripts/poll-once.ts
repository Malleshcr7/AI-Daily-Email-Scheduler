import "dotenv/config";
import { pollReplies } from "../lib/imap";

async function main() {
  console.log("Running pollReplies...");
  await pollReplies();
  console.log("Done.");
}

main().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
