import { plans, type Plan } from "./plans"
const H = 3600000,
  D = 24 * H
const local = (t: number) => new Date(t - 6 * H)
function windowAt(t: number, holidays: string[]) {
  const d = local(t),
    date = d.toISOString().slice(0, 10),
    day = d.getUTCDay()
  const start = Date.parse(date + "T14:00:00Z")
  return {
    start,
    end: start + (day === 6 ? 4 : 9) * H,
    open: day !== 0 && !holidays.includes(date),
  }
}
export function businessMinutes(from: Date, minutes: number, holidays: string[] = []) {
  let t = from.getTime(),
    remaining = minutes * 60000
  for (let i = 0; i < 400; i++) {
    const w = windowAt(t, holidays)
    if (w.open && t < w.end) {
      t = Math.max(t, w.start)
      const available = w.end - t
      if (remaining <= available) return new Date(t + remaining)
      remaining -= available
    }
    t = w.start + D
  }
  throw new Error("Business calendar exhausted")
}
export function businessDays(from: Date, days: number, holidays: string[] = []) {
  let t = from.getTime()
  const first = windowAt(t, holidays)
  if (first.open && t < first.end) t = first.start + D
  for (let i = 0; i < 400; i++) {
    const w = windowAt(t, holidays)
    if (w.open && --days === 0) return new Date(w.end)
    t = w.start + D
  }
  throw new Error("Business calendar exhausted")
}
export function responseDeadline(
  plan: Plan,
  priority: string,
  created: Date,
  holidays: string[] = [],
) {
  const p = plans[plan]
  if (priority === "CRITICAL" || priority === "HIGH")
    return new Date(created.getTime() + (priority === "CRITICAL" ? p.critical : p.high) * 60000)
  if (priority === "MEDIUM" && p.normal) return businessMinutes(created, p.normal, holidays)
  return businessDays(created, priority === "LOW" ? p.low : 1, holidays)
}
export function configuredHolidays() {
  return (process.env.BELIZE_HOLIDAYS || "").split(",").filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x))
}
export function slaState(due: Date | null, response: Date | null, now = new Date()) {
  if (!due) return "Not contracted"
  if (response) return response <= due ? "Met" : "Breached"
  return now > due ? "Overdue" : "Awaiting response"
}
