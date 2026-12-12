import { randomBytes } from "node:crypto"
import { readFileSync, writeFileSync, existsSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { parse } from "dotenv"
const secret = () => randomBytes(32).toString("hex")
const local = "mysql://portal:"
if (!existsSync(".env")) {
  const env = readFileSync(".env.example", "utf8")
    .replaceAll("replace_me", secret())
    .replace("replace_root", secret())
    .replace("BETTER_AUTH_SECRET=", "BETTER_AUTH_SECRET=" + secret())
  writeFileSync(".env", env, { flag: "wx", mode: 0o600 })
  console.log("Wrote local .env with generated credentials.")
}
const env = parse(readFileSync(".env"))
if (
  env.DATABASE_URL !== local + env.MYSQL_PASSWORD + "@127.0.0.1:3307/leonet" ||
  (process.env.DATABASE_URL && process.env.DATABASE_URL !== env.DATABASE_URL) ||
  !env.MYSQL_PASSWORD ||
  env.MYSQL_PASSWORD === "replace_me" ||
  !env.BETTER_AUTH_SECRET
)
  throw Error("Local setup only. For a custom .env, use npm run generate and npm run migrate.")
function run(program, args) {
  const result = spawnSync(program, args, { stdio: "inherit", env: { ...process.env, ...env } })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
run("docker", ["compose", "up", "-d", "--wait"])
for (const task of ["generate", "migrate"])
  run(process.execPath, [process.env.npm_execpath, "run", task])
console.log(
  "Local MySQL ready. Configure Resend before invitations. Create the first admin with npm run admin -- you@example.com, then run npm run dev.",
)
