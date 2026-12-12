import { Brand } from "./brand"
import Link from "next/link"
import { requireUser } from "@/lib/session"
import { db } from "@/lib/db"
import { scope, can } from "@/lib/policy"
import { Menu } from "./menu"
export async function Header({ active }: { active: "tickets" | "users" | "new" | "workspace" }) {
  const user = await requireUser()
  const notices = await db.notice.findMany({
    where: { userId: user.id, seen: false, ticket: scope(user) },
    select: { id: true, ticketId: true, label: true, ticket: { select: { subject: true } } },
    orderBy: { id: "desc" },
    take: 10,
  })
  const links = [
    ["workspace", "/workspace", "Workspace"],
    ["tickets", "/tickets", can(user, "queue") ? "Ticket queue" : "My tickets"],
  ]
  if (can(user, "create")) links.push(["new", "/tickets/new", "New ticket"])
  if (user.role === "admin") links.push(["users", "/users", "Users & roles"])
  return (
    <header className="appHead">
      <div className="wrap">
        <Brand />
        <nav>
          {links.map(([key, href, title]) => (
            <Link key={key} href={href} aria-current={key === active ? "page" : undefined}>
              {title}
            </Link>
          ))}
        </nav>
        <Menu user={user} notices={notices} />
      </div>
    </header>
  )
}
