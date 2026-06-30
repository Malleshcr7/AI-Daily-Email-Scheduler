import "dotenv/config";
import { ImapFlow } from "imapflow";

function asUids(r: false | number[] | undefined): number[] {
  return Array.isArray(r) ? r : [];
}

async function main() {
  const client = new ImapFlow({
    host: process.env.IMAP_HOST!,
    port: Number(process.env.IMAP_PORT ?? "993"),
    secure: true,
    auth: { user: process.env.IMAP_USER!, pass: process.env.IMAP_PASS! },
    logger: false,
  });

  await client.connect();
  const lock = await client.getMailboxLock("INBOX");
  try {
    const unseen = asUids(await client.search({ seen: false }, { uid: true }));
    const ariseSubject = asUids(
      await client.search({ header: { subject: "arise" } }, { uid: true })
    );
    console.log("UNSEEN count:", unseen.length, "uids:", unseen.slice(-5));
    console.log("Subject arise count:", ariseSubject.length, "uids:", ariseSubject.slice(-5));

    const check = Array.from(
      new Set([...unseen.slice(-10), ...ariseSubject.slice(-5)])
    );
    for (const uid of check) {
      for await (const msg of client.fetch(
        String(uid),
        { envelope: true, flags: true },
        { uid: true }
      )) {
        console.log({
          uid,
          subject: msg.envelope?.subject,
          from: msg.envelope?.from?.[0]?.address,
          inReplyTo: msg.envelope?.inReplyTo,
          flags: msg.flags,
        });
      }
    }
  } finally {
    lock.release();
    await client.logout();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
