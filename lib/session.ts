import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "./auth"
import { db } from "./db"
import { can } from "./policy"
import { cache } from "react"
export const viewer = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  const user = await db.user.findFirst({
    where: { id: session.user.id, banned: false },
    select: { id: true, name: true, email: true, role: true, organizationId: true },
  })
  return user && can(user, "own") ? user : null
})
export async function requireUser(path = "/tickets") {
  const user = await viewer()
  if (!user) redirect("/sign-in?next=" + encodeURIComponent(path))
  return user
}
