import { notFound } from "next/navigation"
import { Headset, Shield, User, Search } from "lucide-react"
import { Header } from "@/components/header"
import { UserDialog } from "@/components/forms"
import { Avatar, Pagination } from "@/components/ui"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/session"
import { filters } from "@/lib/schema"
import type { Query } from "@/lib/queries"
export default async function Users({ searchParams }: { searchParams: Promise<Query> }) {
  const me = await requireUser()
  if (me.role !== "admin") notFound()
  const params = await searchParams,
    { q, page: p } = filters.parse(params)
  const where = q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }] } : {}
  const count = await db.user.count({ where }),
    size = 8,
    page = Math.max(1, Math.min(p, Math.ceil(count / size)))
  const users = await db.user.findMany({
    where,
    select: { id: true, name: true, email: true, role: true, banned: true, emailVerified: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: size,
    skip: (page - 1) * size,
  })
  const permissions = [
    [Shield, "Admin", "Manage users, roles and all tickets."],
    [Headset, "Agent", "View, assign and resolve tickets. Add internal notes."],
    [Headset, "Operations", "Manage client contracts, assets, tickets and field visits."],
    [Headset, "Field technician", "Record onsite service and support tickets."],
    [Shield, "Finance", "Issue invoices and record payments."],
    [User, "Sales", "Manage enquiries, agreements and professional service quotes."],
    [User, "Client admin / approver", "View company requests and approve quoted services."],
    [User, "Client", "Create, view and reply to their own tickets."],
  ] as const
  return (
    <>
      <Header active="users" />
      <main className="wrap dashboard">
        <div className="between pageTitle">
          <div>
            <h1>Users & roles</h1>
            <p>Manage who can access the portal and what they can do.</p>
          </div>
          <UserDialog />
        </div>
        <div className="columns">
          <section className="panel list">
            <div className="between filters">
              <h2>Users</h2>
              <form action="/users">
                <span className="inputIcon">
                  <Search />
                  <input
                    name="q"
                    type="search"
                    placeholder="Search users"
                    aria-label="Search users"
                    defaultValue={q}
                    maxLength={100}
                  />
                </span>
              </form>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div className="inline">
                          <Avatar name={u.name} />
                          <div>
                            <strong>{u.name}</strong>
                            <small className="block">{u.email}</small>
                          </div>
                        </div>
                      </td>
                      <td className="caps">{u.role}</td>
                      <td>
                        <span
                          className={
                            "badge " +
                            (u.banned
                              ? "disabled"
                              : u.emailVerified
                                ? "RESOLVED"
                                : "AWAITING_REPLY")
                          }
                        >
                          {u.banned ? "Disabled" : u.emailVerified ? "Active" : "Invited"}
                        </span>
                      </td>
                      <td>{u.id === me.id ? "You" : <UserDialog account={u} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!count && <p>No accounts found.</p>}
            <Pagination count={count} page={page} params={params} path="/users" size={size} />
          </section>
          <aside className="panel stack">
            <h2>Role permissions</h2>
            {permissions.map(([Icon, title, description]) => (
              <div key={title} className="permission">
                <Icon />
                <div>
                  <strong>{title}</strong>
                  <p>{description}</p>
                </div>
              </div>
            ))}
          </aside>
        </div>
      </main>
    </>
  )
}
