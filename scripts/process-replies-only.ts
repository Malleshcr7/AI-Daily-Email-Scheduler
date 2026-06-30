import "dotenv/config";
import { pollReplies } from "../lib/imap";

async function main() {
  console.log("Processing schedule replies...");
  await pollReplies();
  console.log("Done.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
