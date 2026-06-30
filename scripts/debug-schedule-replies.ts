import "dotenv/config";
import { ImapFlow } from "imapflow";
import { db } from "../lib/db";

function asUids(r: false | number[] | undefined): number[] {
  return Array.isArray(r) ? r : [];
}

async function main() {
  const schedules = await db.schedule.findMany({
    where: { replies: { none: {} }, emailMessageId: { not: null } },
    orderBy: { sentAt: "desc" },
    take: 5,
    include: { user: true },
  });
  console.log(
    "Pending schedules:",
    schedules.map((s) => ({
      id: s.id,
      subject: s.emailSubject,
      messageId: s.emailMessageId,
      user: s.user.email,
    }))
  );

  const client = new ImapFlow({
    host: process.env.IMAP_HOST!,
    port: 993,
    secure: true,
    auth: { user: process.env.IMAP_USER!, pass: process.env.IMAP_PASS! },
    logger: false,
  });
  await client.connect();
  const lock = await client.getMailboxLock("INBOX");
  try {
    for (const s of schedules) {
      if (!s.emailMessageId) continue;
      const uids = asUids(
        await client.search(
          { header: { "In-Reply-To": s.emailMessageId } },
          { uid: true }
        )
      );
      console.log(`\nSchedule ${s.id}: In-Reply-To search =>`, uids);
      for (const uid of uids) {
        for await (const msg of client.fetch(
          String(uid),
          { envelope: true, source: true },
          { uid: true }
        )) {
          console.log({
            uid,
            subject: msg.envelope?.subject,
            from: msg.envelope?.from?.[0]?.address,
            inReplyTo: msg.envelope?.inReplyTo,
          });
          const body = msg.source?.toString("utf-8") ?? "";
          const plain = body.match(/Content-Type: text\/plain[\s\S]*?\r?\n\r?\n([\s\S]*?)(?:\r?\n--|$)/i)?.[1]?.slice(0, 200);
          console.log("body preview:", plain?.replace(/=\r?\n/g, ""));
        }
      }
    }

    const recent = asUids(await client.search({ all: true }, { uid: true })).slice(-10);
    console.log("\nRecent UIDs:", recent);
    for (const uid of recent) {
      for await (const msg of client.fetch(String(uid), { envelope: true }, { uid: true })) {
        if (msg.envelope?.inReplyTo?.length) {
          console.log({
            uid,
            subject: msg.envelope?.subject,
            from: msg.envelope?.from?.[0]?.address,
            inReplyTo: msg.envelope?.inReplyTo,
          });
        }
      }
    }
  } finally {
    lock.release();
    await client.logout();
  }
}

main().catch(console.error);
