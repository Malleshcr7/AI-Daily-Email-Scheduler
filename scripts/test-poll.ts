import "dotenv/config";
import { pollReplies } from "../lib/imap";
import { db } from "../lib/db";

async function main() {
  const schedules = await db.schedule.findMany({
    where: { emailMessageId: { not: null } },
    include: { replies: true },
    orderBy: { sentAt: "desc" },
    take: 1,
  });
  console.log("Latest schedule:", schedules[0]?.emailMessageId, "replies:", schedules[0]?.replies.length);
  await pollReplies();
  const after = await db.schedule.findFirst({
    where: { id: schedules[0]?.id },
    include: { replies: true },
  });
  console.log("After poll replies:", after?.replies.length);
  const user = await db.user.findUnique({ where: { id: process.env.USER_ID! } });
  console.log("wakeTime:", user?.wakeTime);
}

main().catch(console.error);
