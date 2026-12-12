import { db } from "./db"
export function agents() {
  return db.user.findMany({
    where: { banned: false, role: { in: ["agent", "admin", "operations", "field"] } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  })
}
export function belizeMidnight(now = new Date()) {
  // Belize observes UTC−6 year round.
  const offset = 6 * 3600000
  return new Date(Math.floor((now.getTime() - offset) / 86400000) * 86400000 + offset)
}
export const date = (d: Date, time = false) =>
  d.toLocaleString("en-US", {
    timeZone: "America/Belize",
    month: "short",
    day: "numeric",
    year: time ? undefined : "numeric",
    hour: time ? "numeric" : undefined,
    minute: time ? "2-digit" : undefined,
  })
export type Query = Record<string, string | undefined>
export function pageLink(path: string, params: Query, page: number) {
  const query = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (typeof v === "string" && v) query.set(k, v)
  query.set("page", String(page))
  return path + "?" + query
}
