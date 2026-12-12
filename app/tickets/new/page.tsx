import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import { can } from "@/lib/policy"
import { Header } from "@/components/header"
import { requireUser } from "@/lib/session"
import { NewTicket } from "@/components/forms"
import { Lightbulb, Check, ShieldCheck } from "lucide-react"
export default async function Page() {
  const user = await requireUser("/tickets/new")
  if (!can(user, "create")) notFound()
  const companies = can(user, "queue")
    ? await db.organization.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } })
    : []
  const assets = user.organizationId
    ? await db.asset.findMany({
        where: { organizationId: user.organizationId, covered: true },
        select: { id: true, name: true },
      })
    : []
  return (
    <>
      <Header active="new" />
      <main className="wrap dashboard">
        <div className="pageTitle">
          <h1>New ticket</h1>
          <p>Tell us what happened so we can help.</p>
        </div>
        <div className="columns">
          <section className="panel">
            <NewTicket companies={companies} assets={assets} />
          </section>
          <aside className="panel stack">
            <h2 className="inline">
              <Lightbulb />
              Helpful details
            </h2>
            {["When did the issue start?", "Who is affected?", "What have you tried?"].map((t) => (
              <div className="inline" key={t}>
                <Check />
                {t}
              </div>
            ))}
            <p className="notice inline">
              <ShieldCheck />
              Leave out passwords and payment details.
            </p>
          </aside>
        </div>
      </main>
    </>
  )
}
