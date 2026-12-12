import "dotenv/config"
import { randomBytes } from "node:crypto"
import { spawnSync } from "node:child_process"
import { auth } from "../lib/auth"
import { db } from "../lib/db"
if (
  process.env.ALLOW_TEST_DATA !== "1" ||
  !["localhost", "127.0.0.1"].includes(new URL(process.env.DATABASE_URL!).hostname) ||
  process.env.BETTER_AUTH_URL !== "http://localhost:3000"
)
  throw Error("Use an isolated local database and ALLOW_TEST_DATA=1.")
const run = randomBytes(6).toString("hex"),
  password = randomBytes(20).toString("hex")
try {
  for (const role of ["admin", "client", "agent", "other"] as const) {
    await auth.api.createUser({
      body: {
        name: "Test " + role + " " + run,
        email: role + run + "@example.test",
        password,
        role: role === "other" ? "client" : role,
        data: { emailVerified: true },
      },
    })
  }
} finally {
  await db.$disconnect()
}
const result = spawnSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test"], {
  stdio: "inherit",
  env: { ...process.env, TEST_RUN: run, TEST_PASSWORD: password },
})
process.exitCode = result.status ?? 1
