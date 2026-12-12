import { createAccessControl } from "better-auth/plugins/access"
import { defaultStatements, adminAc } from "better-auth/plugins/admin/access"
const all = ["create", "own", "queue", "manage", "note"] as const
export const ac = createAccessControl({ ...defaultStatements, ticket: all })
const client = () => ac.newRole({ ticket: ["create", "own"] })
const technician = () => ac.newRole({ ticket: all })
export const roles = {
  client: client(),
  client_admin: client(),
  approver: client(),
  agent: technician(),
  operations: technician(),
  field: technician(),
  finance: ac.newRole({ ticket: ["own"] }),
  sales: ac.newRole({ ticket: ["own"] }),
  admin: ac.newRole({ ...adminAc.statements, ticket: all }),
}
export type Actor = { id: string; role: string; organizationId?: number | null }
export function can(user: Actor, action: (typeof all)[number]) {
  if (!Object.hasOwn(roles, user.role)) return false
  return roles[user.role as keyof typeof roles].authorize({ ticket: [action] }).success
}
export const isClient = (u: Actor) => ["client", "client_admin", "approver"].includes(u.role)
export function scope(user: Actor) {
  if (can(user, "queue")) return {}
  if (!can(user, "own")) throw new Error("Unknown role")
  if (user.organizationId && ["client_admin", "approver"].includes(user.role))
    return {
      OR: [{ organizationId: user.organizationId }, { requesterId: user.id, organizationId: null }],
    }
  if (user.organizationId)
    return {
      requesterId: user.id,
      OR: [{ organizationId: user.organizationId }, { organizationId: null }],
    }
  return { requesterId: user.id, organizationId: null }
}
export function messageScope(user: Actor) {
  return can(user, "note") ? {} : { internal: false }
}
export const allow = (user: Actor, roles: string[]) => roles.includes(user.role)
