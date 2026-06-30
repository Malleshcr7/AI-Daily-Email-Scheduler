import "dotenv/config";
import { db } from "../lib/db";

async function main() {
  const users = await db.user.findMany({
    select: { id: true, email: true, accountRole: true, name: true },
  });
  console.log("Users:", JSON.stringify(users, null, 2));
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect());
