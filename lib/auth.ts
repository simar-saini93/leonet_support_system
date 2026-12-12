import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { admin } from "better-auth/plugins"
import { sendMail } from "./mail"
import { db } from "./db"
import { roles, ac } from "./policy"
if (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32)
  throw new Error("Configure BETTER_AUTH_SECRET with at least 32 random characters")
export const origin = new URL(process.env.BETTER_AUTH_URL!).origin
if (
  !["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname) &&
  !origin.startsWith("https://")
)
  throw new Error("Use HTTPS for remote deployments")
export const auth = betterAuth({
  appName: "Leonet Support",
  baseURL: origin,
  advanced: { ipAddress: { ipAddressHeaders: ["x-real-ip"] } },
  database: prismaAdapter(db, { provider: "mysql", transaction: true }),
  plugins: [admin({ ac, roles, defaultRole: "client", adminRoles: ["admin"] })],
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/request-password-reset": { window: 60, max: 4 },
    },
  },
  session: { expiresIn: 604800, updateAge: 86400 },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 1800,
    async sendResetPassword({ user, url }) {
      await sendMail(
        user.email,
        "Set your Leonet Support password",
        "Use this link to set your password within 30 minutes:\n\n" +
          url +
          "\n\nIf you didn’t request access or a password reset, ignore this email.",
      )
    },
    async onPasswordReset({ user }) {
      await db.user.update({ where: { id: user.id }, data: { emailVerified: true } })
    },
  },
})
