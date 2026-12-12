import { z } from "zod"
export const rolesList = [
  "client",
  "client_admin",
  "approver",
  "agent",
  "operations",
  "field",
  "finance",
  "sales",
  "admin",
] as const
export const statuses = ["OPEN", "IN_PROGRESS", "AWAITING_REPLY", "RESOLVED"] as const
export const priorities = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const
export const categories = [
  "Hardware",
  "Software",
  "Network",
  "Email",
  "Account access",
  "Other",
] as const
export const labels = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  AWAITING_REPLY: "Awaiting reply",
  RESOLVED: "Resolved",
  LOW: "Low",
  MEDIUM: "Normal",
  CRITICAL: "Critical",
  client_admin: "Client admin",
  approver: "Client approver",
  operations: "Operations",
  field: "Field technician",
  finance: "Finance",
  sales: "Sales",
  HIGH: "High",
  client: "Client",
  agent: "Agent",
  admin: "Admin",
}
export const identifier = z.coerce.number().int().positive().max(2147483647)
export const userKey = z.string().regex(/^[a-zA-Z0-9_-]{1,191}$/)
export const text = z.string().trim().min(1, "Enter a description or reply.").max(8000)
export const ticketForm = z.object({
  subject: z.string().trim().min(3, "Enter at least 3 characters for the subject.").max(160),
  category: z.enum(categories),
  priority: z.enum(priorities),
  body: text,
  organizationId: z.coerce.number().int().nonnegative().optional(),
  assetId: z.coerce.number().int().nonnegative().optional(),
})
const version = z.coerce.number().int().nonnegative()
export const editForm = z.object({
  id: identifier,
  version,
  status: z.enum(statuses),
  priority: z.enum(priorities),
  assigneeId: z.union([userKey, z.literal("")]),
})
export const replyForm = z.object({
  id: identifier,
  body: text,
  kind: z.enum(["public", "internal"]),
})
export const inviteForm = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email().max(191).toLowerCase(),
  role: z.enum(rolesList),
})
export const accountForm = z.object({
  id: userKey,
  role: z.enum(rolesList),
  state: z.enum(["enabled", "disabled", "resend"]),
})
export const filters = z.object({
  q: z.string().trim().max(100).catch(""),
  status: z.enum(statuses).optional().catch(undefined),
  priority: z.enum(priorities).optional().catch(undefined),
  agent: userKey.optional().catch(undefined),
  page: identifier.max(100000).catch(1),
})
export function replyStatus(current: (typeof statuses)[number], staff: boolean, internal: boolean) {
  if (internal) return current
  if (staff) return "AWAITING_REPLY"
  return current === "RESOLVED" ? "OPEN" : current === "AWAITING_REPLY" ? "IN_PROGRESS" : current
}
export function safeNext(path?: string) {
  return path === "/workspace"
    ? path
    : path && /^\/tickets(?:\/(?:new|[0-9]+))?$/.test(path)
      ? path
      : "/tickets"
}
