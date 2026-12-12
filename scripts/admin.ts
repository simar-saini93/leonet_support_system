import "dotenv/config"
import { randomBytes } from "node:crypto"
import { z } from "zod"
import { db } from "../lib/db"
import { auth } from "../lib/auth"
try {
  const email = z.email().max(191).parse(process.argv[2]).toLowerCase()
  const password = z
    .string()
    .min(12)
    .max(128)
    .parse(process.env.ADMIN_PASSWORD || randomBytes(21).toString("base64url"))
  if (await db.user.count({ where: { role: "admin" } }))
    throw new Error("An administrator exists. Use Users & roles to invite another.")
  await auth.api.createUser({
    body: { email, name: "Portal Admin", role: "admin", password, data: { emailVerified: true } },
  })
  console.log("Administrator created for", email)
  if (!process.env.ADMIN_PASSWORD)
    console.log("Store this password securely. It will only appear once:", password)
} finally {
  await db.$disconnect()
}
