import { notFound } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, LockKeyhole } from "lucide-react"
import { Header } from "@/components/header"
import { requireUser } from "@/lib/session"
import { db } from "@/lib/db"
import { scope, messageScope, can } from "@/lib/policy"
import { identifier } from "@/lib/schema"
import { agents, date } from "@/lib/queries"
import { Badge, Priority, Avatar } from "@/components/ui"
import { Reply, Manage } from "@/components/forms"
import { slaState } from "@/lib/sla"
import { StartResponse } from "@/components/msp-form"
import { SavedAttachments } from "@/components/attachments"
export default async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ before?: string }>
}) {
  const result = identifier.safeParse((await params).id)
  if (!result.success) notFound()
  const id = result.data,
    user = await requireUser("/tickets/" + id)
  const before = identifier.safeParse((await searchParams).before)
  const staff = can(user, "manage")
  const t = await db.ticket.findFirst({
    where: { id, ...scope(user) },
    include: {
      organization: { select: { name: true } },
      asset: { select: { name: true } },
      assignee: { select: { name: true } },
      messages: {
        where: { ...messageScope(user), ...(before.success ? { id: { lt: before.data } } : {}) },
        take: 51,
        orderBy: { id: "desc" },
        include: {
          author: { select: { name: true } },
          files: { select: { id: true, name: true, mime: true, label: true } },
        },
      },
    },
  })
  if (!t || (!staff && !can(user, "create"))) notFound()
  const messages = t.messages.slice(0, 50).reverse()
  return (
    <>
      <Header active="tickets" />
      <main className="wrap dashboard">
        <Link href="/tickets" className="link inline">
          <ArrowLeft size={19} />
          {staff ? "Ticket queue" : "My tickets"}
        </Link>
        <div className="row detailTitle">
          <h1>
            <em>#{id}</em> {t.subject}
          </h1>
          <Badge value={t.status} />
        </div>
        <div className="columns">
          <section className="panel">
            <h2>Conversation</h2>
            {t.messages.length > 50 && (
              <Link className="link" href={"?before=" + messages[0].id}>
                Earlier messages
              </Link>
            )}
            {messages.map((m) => (
              <article className={m.internal ? "message private" : "message"} key={m.id}>
                <Avatar name={m.author.name} />
                <div>
                  <div className="between">
                    <div className="inline">
                      <strong>{m.author.name}</strong>
                      <small>
                        {m.authorId === user.id
                          ? "You"
                          : m.authorId === t.requesterId
                            ? "Requester"
                            : "Support"}
                      </small>
                    </div>
                    <small>{date(m.createdAt, true)}</small>
                  </div>
                  {m.internal && (
                    <small className="inline">
                      <LockKeyhole size={15} /> Internal note
                    </small>
                  )}
                  <p>{m.body}</p>
                  <SavedAttachments files={m.files} />
                </div>
              </article>
            ))}
            {before.success ? (
              <Link href={"/tickets/" + id} className="link">
                Latest messages
              </Link>
            ) : (
              <Reply id={id} staff={staff} resolved={t.status === "RESOLVED"} />
            )}
          </section>
          <aside className="panel stack">
            <h2>{staff ? "Manage ticket" : "Ticket details"}</h2>
            {t.organization && (
              <p>
                {t.organization.name} · {t.planSnapshot || "No active plan"}
              </p>
            )}
            {t.asset && <p>Device: {t.asset.name}</p>}
            <p>
              Response SLA: {slaState(t.responseDue, t.firstResponseAt)}
              {t.responseDue && (
                <small className="block">Due {date(t.responseDue, true)} Belize time</small>
              )}
            </p>
            {staff && !t.firstResponseAt && t.status !== "RESOLVED" && <StartResponse id={id} />}
            <dl>
              {!staff && (
                <div>
                  <dt>Priority</dt>
                  <dd>
                    <Priority value={t.priority} />
                  </dd>
                </div>
              )}
              <div>
                <dt>Category</dt>
                <dd>{t.category}</dd>
              </div>
              {!staff && (
                <div>
                  <dt>Assigned to</dt>
                  <dd>{t.assignee?.name || "Unassigned"}</dd>
                </div>
              )}
              <div>
                <dt>Created</dt>
                <dd>{date(t.createdAt)}</dd>
              </div>
            </dl>
            <Manage
              key={t.version}
              ticket={{
                id,
                status: t.status,
                assigneeId: t.assigneeId,
                priority: t.priority,
                version: t.version,
              }}
              staff={staff}
              agents={staff ? await agents() : []}
            />
          </aside>
        </div>
      </main>
    </>
  )
}
