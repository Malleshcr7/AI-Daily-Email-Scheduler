import "dotenv/config";
import { ImapFlow } from "imapflow";

const TARGET = "<c281a7cf-1bdb-1129-25bf-d8adb25127c8@gmail.com>";

async function searchMailbox(client: ImapFlow, mailbox: string) {
  const lock = await client.getMailboxLock(mailbox);
  try {
    const uids = await client.search(
      { header: { "In-Reply-To": TARGET } },
      { uid: true }
    );
    const list = Array.isArray(uids) ? uids : [];
    console.log(`${mailbox}: ${list.length} match(es)`);
    for (const uid of list) {
      for await (const msg of client.fetch(
        uid,
        { envelope: true, source: true },
        { uid: true }
      )) {
        console.log("  uid", uid, "from", msg.envelope?.from?.[0]?.address);
        console.log("  subject", msg.envelope?.subject);
        const src = msg.source?.toString("utf-8") ?? "";
        const plain = src.match(/Content-Type: text\/plain[\s\S]*?\r?\n\r?\n([\s\S]*?)(?=\r?\n--|\r?\nContent-Type:|$)/i);
        console.log("  body preview:", (plain?.[1] ?? src.slice(-200)).slice(0, 120));
      }
    }
  } finally {
    lock.release();
  }
}

async function main() {
  const client = new ImapFlow({
    host: process.env.IMAP_HOST!,
    port: 993,
    secure: true,
    auth: { user: process.env.IMAP_USER!, pass: process.env.IMAP_PASS! },
    logger: false,
  });
  await client.connect();
  await searchMailbox(client, "INBOX");
  try {
    await searchMailbox(client, "[Gmail]/Sent Mail");
  } catch (e) {
    console.log("Sent Mail error:", e);
  }
  await client.logout();
}

main().catch(console.error);
