export const plans = {
  Essential: {
    base: 450,
    endUser: 55,
    network: 30,
    server: 250,
    onsite: 0,
    overtime: 130,
    discount: 10,
    onboarding: 500,
    critical: 120,
    high: 240,
    normal: 0,
    low: 2,
  },
  Business: {
    base: 750,
    endUser: 90,
    network: 20,
    server: 225,
    onsite: 2,
    overtime: 110,
    discount: 15,
    onboarding: 750,
    critical: 60,
    high: 120,
    normal: 240,
    low: 1,
  },
  Premium: {
    base: 1200,
    endUser: 130,
    network: 10,
    server: 200,
    onsite: 6,
    overtime: 95,
    discount: 20,
    onboarding: 1000,
    critical: 30,
    high: 60,
    normal: 120,
    low: 1,
  },
} as const
export type Plan = keyof typeof plans
export const planNames = ["Essential", "Business", "Premium"] as const
export const zones = {
  "Belize City": 0,
  "Belize District": 40,
  "Belmopan / San Ignacio / Orange Walk": 100,
  "Corozal / Dangriga / Placencia": 150,
  "Ambergris Caye / Caye Caulker / Punta Gorda": 250,
} as const
export const zoneNames = Object.keys(zones) as (keyof typeof zones)[]
export const assetKinds = ["End-user", "Network", "Server"] as const
export const money = (cents: number) =>
  "BZD " +
  (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export function monthly(plan: Plan, endUsers: number, network: number, servers: number) {
  const p = plans[plan]
  return 100 * (p.base + endUsers * p.endUser + network * p.network + servers * p.server)
}
export const onboarding = (plan: Plan, months: number) =>
  months >= 12 ? 0 : plans[plan].onboarding * 100
export const periodOf = (date: Date) =>
  new Date(date.getTime() - 6 * 3600000).toISOString().slice(0, 7)
export function periodBounds(period: string) {
  const [y, m] = period.split("-").map(Number)
  return { gte: new Date(Date.UTC(y, m - 1, 1, 6)), lt: new Date(Date.UTC(y, m, 1, 6)) }
}
export function onsiteCharge(
  plan: Plan,
  minutes: number,
  alreadyUsed: number,
  zone: keyof typeof zones,
  afterHours: boolean,
  holiday = false,
  active = true,
) {
  const p = plans[plan],
    rounded = Math.ceil(minutes / 30) * 30
  const included =
    afterHours || !active ? 0 : Math.min(rounded, Math.max(0, p.onsite * 60 - alreadyUsed))
  const billable = rounded - included
  const min = afterHours ? 120 : active && plan === "Premium" ? 30 : 60
  const billMinutes = billable > 0 ? Math.max(min, billable) : 0
  return {
    includedMinutes: included,
    labourCents: Math.round(
      (billMinutes / 60) *
        (afterHours
          ? (holiday ? 300 : 225) * (active ? 1 - p.discount / 100 : 1)
          : active
            ? p.overtime
            : 150) *
        100,
    ),
    travelCents: zones[zone] * 100,
  }
}
export const rateCard = [
  ["Standard technician labour", "150/hr"],
  ["Engineering / projects", "180/hr"],
  ["After-hours onsite", "225/hr"],
  ["Sunday / public holiday onsite", "300/hr"],
  ["Emergency dispatch", "150 + hourly rate"],
  ["New PC setup", "180/device"],
  ["New user onboarding", "75/user"],
  ["Offboarding", "60/user"],
  ["Email migration", "100/mailbox (min. 750)"],
  ["Firewall installation", "450/device"],
  ["Wi-Fi AP installation", "120/AP"],
  ["Printer setup", "90/device"],
  ["Malware cleanup", "150/PC"],
  ["Cabling / server builds / moves / CCTV", "Quoted"],
] as const
