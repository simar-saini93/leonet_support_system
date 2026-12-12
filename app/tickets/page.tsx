import { requireUser } from "@/lib/session"
import { db } from "@/lib/db"
import { can, scope } from "@/lib/policy"
import { Header } from "@/components/header"
import { Badge, Priority, Pagination } from "@/components/ui"
import { agents, belizeMidnight, date, type Query } from "@/lib/queries"
import { filters, labels, priorities, statuses } from "@/lib/schema"
import {
  Plus,
  Search,
  Folder,
  RefreshCw,
  MessageCircleMore,
  CircleCheck,
  ChevronRight,
} from "lucide-react"
import Link from "next/link"
import { slaState } from "@/lib/sla"
export default async function Tickets({ searchParams }: { searchParams: Promise<Query> }) {
  const user = await requireUser()
  const staff = can(user, "queue"),
    params = await searchParams
  const { q, status, priority, agent, page: requested } = filters.parse(params)
  const num = Number(q.replace(/^#/, ""))
  const where = {
    AND: [scope(user)],
    status,
    priority,
    assigneeId: staff && agent ? (agent === "none" ? null : agent) : undefined,
    ...(q
      ? {
          OR: [
            { subject: { contains: q } },
            ...(Number.isInteger(num) && num > 0 && num < 2147483648 ? [{ id: num }] : []),
            ...(staff ? [{ requester: { name: { contains: q } } }] : []),
          ],
        }
      : {}),
  }
  const size = 8
  const [count, people, stats] = await Promise.all([
    db.ticket.count({ where }),
    staff ? agents() : [],
    staff
      ? Promise.all(
          statuses.map((s) =>
            db.ticket.count({
              where: {
                status: s,
                ...(s === "RESOLVED" ? { resolvedAt: { gte: belizeMidnight() } } : {}),
              },
            }),
          ),
        )
      : [],
  ])
  const page = Math.max(1, Math.min(requested, Math.ceil(count / size)))
  const tickets = await db.ticket.findMany({
    where,
    include: {
      organization: { select: { name: true } },
      requester: { select: { name: true } },
      assignee: { select: { name: true } },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * size,
    take: size,
  })
  return (
    <>
      <Header active="tickets" />
      <main className="wrap dashboard">
        <div className="between pageTitle">
          <div>
            <h1>{staff ? "Ticket queue" : "My tickets"}</h1>
            {!staff && <p>Track your requests and reply to your support team.</p>}
          </div>
          {can(user, "create") && (
            <Link className="btn" href="/tickets/new">
              <Plus size={21} />
              New ticket
            </Link>
          )}
        </div>
        {staff && (
          <div className="metrics">
            {[Folder, RefreshCw, MessageCircleMore, CircleCheck].map((Icon, i) => (
              <div className="panel" key={i}>
                <i className={statuses[i]}>
                  <Icon />
                </i>
                <div>
                  <strong>{stats[i]}</strong>
                  <small>{i === 3 ? "Resolved today" : labels[statuses[i]]}</small>
                </div>
              </div>
            ))}
          </div>
        )}
        <section className="panel list">
          <form className="filters" action="/tickets" key={JSON.stringify(params)}>
            <span className="inputIcon">
              <Search />
              <input
                name="q"
                aria-label="Search tickets"
                defaultValue={q}
                placeholder="Search tickets"
                maxLength={100}
              />
            </span>
            {staff && (
              <select name="agent" aria-label="Assignee" defaultValue={agent || ""}>
                <option value="">All agents</option>
                <option value="none">Unassigned</option>
                {people.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
            <select name="status" aria-label="Status" defaultValue={status || ""}>
              <option value="">All statuses</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {labels[s]}
                </option>
              ))}
            </select>
            <select name="priority" aria-label="Priority" defaultValue={priority || ""}>
              <option value="">All priorities</option>
              {priorities.map((s) => (
                <option key={s} value={s}>
                  {labels[s]}
                </option>
              ))}
            </select>
            <button className="btn light">Apply</button>
            {(q || agent || status || priority) && (
              <Link className="link" href="/tickets">
                Clear
              </Link>
            )}
          </form>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Subject</th>
                  {staff && <th>Requester</th>}
                  <th>Status</th>
                  <th>Priority</th>
                  <th>SLA</th>
                  <th>{staff ? "Assignee" : "Updated"}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id}>
                    <td className="blue">#{t.id}</td>
                    <td>
                      <Link className="subject" href={"/tickets/" + t.id}>
                        {t.subject}
                      </Link>
                      {t.organization && <small className="block">{t.organization.name}</small>}
                    </td>
                    {staff && <td data-label="Requester">{t.requester.name}</td>}
                    <td>
                      <Badge value={t.status} />
                    </td>
                    <td>
                      <Priority value={t.priority} />
                    </td>
                    <td>{slaState(t.responseDue, t.firstResponseAt)}</td>
                    <td data-label={staff ? "Assigned" : "Updated"}>
                      {staff ? t.assignee?.name || "Unassigned" : date(t.updatedAt, true)}
                    </td>
                    <td>
                      <ChevronRight size={17} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!count && (
            <div className="empty">
              <h2>{q || status || priority || agent ? "No matching tickets" : "No tickets yet"}</h2>
              <Link
                className="link"
                href={q || status || priority || agent ? "/tickets" : "/tickets/new"}
              >
                {q || status || priority || agent ? "Clear filters" : "Create a ticket"}
              </Link>
            </div>
          )}
          <Pagination count={count} page={page} size={size} path="/tickets" params={params} />
        </section>
      </main>
    </>
  )
}
