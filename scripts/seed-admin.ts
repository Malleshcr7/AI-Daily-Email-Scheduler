import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL ?? "admin@localhost";
  const password = process.env.ADMIN_PASSWORD ?? "admin123";
  const hash = await bcrypt.hash(password, 10);

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    await db.user.update({
      where: { email },
      data: { passwordHash: hash, accountRole: "admin" },
    });
    console.log("Admin updated:", email);
  } else {
    await db.user.create({
      data: {
        email,
        passwordHash: hash,
        name: "Admin",
        accountRole: "admin",
        interests: "[]",
        skillsKnown: "[]",
      },
    });
    console.log("Admin created:", email);
  }

  // Migrate legacy user without password
  const legacy = await db.user.findFirst({
    where: { email: "telugumallesh79@gmail.com" },
  });
  if (legacy && !legacy.passwordHash) {
    await db.user.update({
      where: { id: legacy.id },
      data: {
        passwordHash: await bcrypt.hash("user123", 10),
        accountRole: "user",
      },
    });
    console.log("Legacy user password set: telugumallesh79@gmail.com / user123");
  }
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect());
