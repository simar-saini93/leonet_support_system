import { PrismaClient } from "@/generated/prisma/client"
import { PrismaMariaDb } from "@prisma/adapter-mariadb"
const scope = globalThis as typeof globalThis & { portalDb?: PrismaClient }
const url = new URL(process.env.DATABASE_URL!)
if (url.protocol !== "mysql:") throw new Error("Expected a MySQL DATABASE_URL")
export const db = (scope.portalDb ??= new PrismaClient({
  adapter: new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    connectionLimit: 8,
    timezone: "+00:00",
    ssl: process.env.MYSQL_TLS === "true" ? { rejectUnauthorized: true } : undefined,
  }),
}))
