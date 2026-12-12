import Link from "next/link"
import { Header } from "@/components/header"
import { MspForm } from "@/components/msp-form"
import { requireUser } from "@/lib/session"
import { db } from "@/lib/db"
import { allow, isClient, can, scope } from "@/lib/policy"
import {
  planNames,
  plans,
  assetKinds,
  zoneNames,
  money,
  monthly,
  periodOf,
  periodBounds,
  type Plan,
} from "@/lib/plans"
import { date } from "@/lib/queries"
import { slaState } from "@/lib/sla"
import { notFound } from "next/navigation"

const Select = ({
  name,
  options,
  initial,
}: {
  name: string
  options: readonly string[]
  initial?: string
}) => (
  <select name={name} defaultValue={initial}>
    {options.map((x) => (
      <option key={x}>{x}</option>
    ))}
  </select>
)
const YesNo = ({ name, yes = true }: { name: string; yes?: boolean }) => (
  <select name={name} defaultValue={yes ? "yes" : "no"}>
    <option value="yes">Yes</option>
    <option value="no">No</option>
  </select>
)
const Hidden = ({ record }: { record: number }) => (
  <input type="hidden" name="record" value={record} />
)
const Empty = ({ text }: { text: string }) => <p className="msp-empty">{text}</p>
export default async function Workspace({
  searchParams,
}: {
  searchParams: Promise<{ company?: string; tab?: string }>
}) {
  const user = await requireUser("/workspace"),
    q = await searchParams
  const client = isClient(user),
    manager = allow(user, ["admin", "operations"]),
    sales = allow(user, ["admin", "operations", "sales"]),
    finance = allow(user, ["admin", "finance"]),
    field = allow(user, ["admin", "operations", "field"])
  const companyView = manager || sales || finance || field || client || user.role === "agent"
  if (!companyView) notFound()
  const companies = await db.organization.findMany({
    where: client ? { id: user.organizationId ?? -1 } : {},
    select: { id: true, name: true, plan: true, active: true },
    orderBy: { name: "asc" },
    take: 200,
  })
  const selected = companies.find((o) => o.id === Number(q.company)) || companies[0]
  const org = selected
    ? await db.organization.findUnique({
        where: { id: selected.id },
        include: {
          branches: true,
          assets: true,
          users: { select: { id: true, name: true, email: true, role: true } },
        },
      })
    : null
  const canBill = finance || (client && allow(user, ["client_admin", "approver"]))
  const canWork =
    sales || manager || finance || (client && allow(user, ["client_admin", "approver"]))
  const tabs = [
    "Overview",
    ...(manager || sales ? ["Contract"] : []),
    "Assets",
    ...(user.role === "admin" ? ["Members"] : []),
    ...(field || client ? ["Visits"] : []),
    ...(canWork ? ["Work orders"] : []),
    ...(canBill ? ["Invoices"] : []),
    ...(sales ? ["Enquiries"] : []),
  ]
  const tab = tabs.includes(q.tab || "") ? q.tab! : "Overview"
  const oid = org?.id
  const ticketScope = oid ? { AND: [{ organizationId: oid }, scope(user)] } : { id: -1 }
  const ticketAccess = can(user, "queue") || can(user, "create")
  const [tickets, visits, orders, invoices, leads, people] = await Promise.all([
    oid && ticketAccess
      ? db.ticket.findMany({
          where: ticketScope,
          select: {
            id: true,
            subject: true,
            status: true,
            responseDue: true,
            firstResponseAt: true,
          },
          orderBy: { updatedAt: "desc" },
          take: 100,
        })
      : [],
    oid && (field || client)
      ? db.visit.findMany({
          where: {
            organizationId: oid,
            ...(client && user.role === "client" ? { ticket: { requesterId: user.id } } : {}),
          },
          orderBy: { scheduledAt: "desc" },
          take: 100,
        })
      : [],
    oid && canWork
      ? db.workOrder.findMany({
          where: { organizationId: oid },
          orderBy: { id: "desc" },
          take: 100,
        })
      : [],
    oid && canBill
      ? db.invoice.findMany({
          where: { organizationId: oid },
          orderBy: { period: "desc" },
          take: 36,
        })
      : [],
    sales && tab === "Enquiries"
      ? db.quoteRequest.findMany({ orderBy: { id: "desc" }, take: 100 })
      : [],
    user.role === "admin" && tab === "Members"
      ? db.user.findMany({
          where: {
            role: { in: ["client", "client_admin", "approver"] },
            OR: [{ organizationId: null }, { organizationId: oid ?? -1 }],
          },
          select: { id: true, name: true, email: true },
          take: 300,
        })
      : [],
  ])
  const counts = assetKinds.map(
    (k) => org?.assets.filter((a) => a.covered && a.kind === k).length || 0,
  )
  const p = org && planNames.includes(org.plan as Plan) ? (org.plan as Plan) : "Essential"
  const period = periodOf(new Date())
  const criticals =
    oid && (manager || canBill)
      ? await db.ticket.findMany({
          where: { organizationId: oid, priority: "CRITICAL", responseDue: periodBounds(period) },
          select: { responseDue: true, firstResponseAt: true },
        })
      : []
  const missed = criticals.filter((t) =>
    ["Overdue", "Breached"].includes(slaState(t.responseDue, t.firstResponseAt)),
  ).length
  const included = visits
    .filter((v) => v.completedAt && periodOf(v.completedAt) === period)
    .reduce((sum, v) => sum + v.includedMinutes, 0)
  const href = (t: string, company = oid) =>
    "/workspace?" +
    new URLSearchParams({ tab: t, ...(company ? { company: String(company) } : {}) })
  return (
    <>
      <Header active="workspace" />
      <main className="wrap dashboard msp-dashboard">
        <div className="pageTitle">
          <p className="msp-kicker">LEONET MANAGED IT</p>
          <h1>{client ? "Your service workspace" : "Service operations"}</h1>
          <p>Manage support, covered infrastructure, service agreements and service delivery.</p>
        </div>
        <div className="msp-layout">
          <aside className="panel msp-sidebar">
            <h2>{client ? "Your company" : "Companies"}</h2>
            {companies.map((c) => (
              <Link key={c.id} className={c.id === oid ? "selected" : ""} href={href(tab, c.id)}>
                {c.name}
                <small>
                  {c.plan} · {c.active ? "Active" : "Inactive"}
                </small>
              </Link>
            ))}
            {!companies.length && (
              <Empty
                text={
                  client
                    ? "Ask Leonet to link your account to your organisation."
                    : "No companies yet."
                }
              />
            )}
            {sales && (
              <details>
                <summary>Add company</summary>
                <MspForm action="company" button="Create">
                  <label>
                    Company name
                    <input required name="name" />
                  </label>
                  <label>
                    Contact email
                    <input required type="email" name="email" />
                  </label>
                  <label>
                    Plan
                    <Select name="plan" options={planNames} />
                  </label>
                </MspForm>
              </details>
            )}
          </aside>
          <div className="msp-content">
            <nav className="msp-tabs" aria-label="Workspace sections">
              {tabs.map((t) => (
                <Link key={t} href={href(t)} aria-current={tab === t ? "page" : undefined}>
                  {t}
                </Link>
              ))}
            </nav>
            {tab === "Enquiries" ? (
              <section className="panel stack">
                <h2>Quotation requests</h2>
                {leads.map((l) => (
                  <div className="msp-record" key={l.id}>
                    <h3>
                      {l.company} · {l.plan}
                    </h3>
                    <p>
                      {l.contact} · {l.email} · {date(l.createdAt)}
                    </p>
                    <p>
                      {l.endUsers} end-user, {l.network} network, {l.servers} servers · {l.months}{" "}
                      months
                    </p>
                    <p>
                      {money(l.monthlyCents)}/month + {money(l.onboardingCents)} onboarding (excl.
                      GST)
                    </p>
                    <p>{l.notes}</p>
                    <MspForm action="quote" button="Update status">
                      <Hidden record={l.id} />
                      <Select
                        name="status"
                        options={["New", "Contacted", "Accepted", "Declined"]}
                        initial={l.status}
                      />
                    </MspForm>
                  </div>
                ))}
                {!leads.length && <Empty text="No enquiries yet." />}
              </section>
            ) : !org ? (
              <section className="panel">
                <h2>No company selected</h2>
                <p>Select or create a company to manage its service.</p>
              </section>
            ) : (
              <>
                <section className="panel msp-company-heading">
                  <div>
                    <p className="msp-kicker">
                      {org.active ? "ACTIVE AGREEMENT" : "NO ACTIVE AGREEMENT"}
                    </p>
                    <h2>{org.name}</h2>
                    <p>
                      {org.plan} · {org.email}
                    </p>
                  </div>
                  <span className="msp-pill">{p}</span>
                </section>
                {tab === "Overview" && (
                  <>
                    <div className="msp-metrics">
                      {[
                        ["Covered end-user devices", counts[0]],
                        ["Network nodes", counts[1]],
                        ["Servers", counts[2]],
                        [
                          "Monthly estimate (excl. GST)",
                          money(monthly(p, counts[0], counts[1], counts[2])),
                        ],
                      ].map(([label, value]) => (
                        <div className="panel" key={label}>
                          <small>{label}</small>
                          <h2>{value}</h2>
                        </div>
                      ))}
                    </div>
                    <section className="panel stack">
                      <h2>Support overview</h2>
                      <div className="msp-metrics">
                        {[
                          ["Open / active", tickets.filter((t) => t.status !== "RESOLVED").length],
                          [
                            "Response overdue / breached",
                            tickets.filter((t) =>
                              ["Overdue", "Breached"].includes(
                                slaState(t.responseDue, t.firstResponseAt),
                              ),
                            ).length,
                          ],
                          ["Onsite hours recorded", included / 60 + " / " + plans[p].onsite],
                        ].map(([l, v]) => (
                          <div key={l}>
                            <small>{l}</small>
                            <h2>{v}</h2>
                          </div>
                        ))}
                      </div>
                      {tickets.slice(0, 10).map((t) => (
                        <div className="msp-line" key={t.id}>
                          <Link href={"/tickets/" + t.id}>
                            #{t.id} {t.subject}
                          </Link>
                          <span>{slaState(t.responseDue, t.firstResponseAt)}</span>
                        </div>
                      ))}
                      {ticketAccess && (
                        <Link className="btn light" href="/tickets">
                          View tickets
                        </Link>
                      )}
                    </section>
                    <section className="panel">
                      <h2>Service agreement</h2>
                      <p>
                        {org.contractStart
                          ? date(org.contractStart) + " · " + org.contractMonths + " months"
                          : "Not activated"}
                      </p>
                      <p>
                        Critical response: {plans[p].critical} minutes · 24/7 remote NOC ·{" "}
                        {plans[p].discount}% professional service discount.
                      </p>
                    </section>
                  </>
                )}
                {tab === "Contract" && (
                  <section className="panel stack">
                    <h2>Service agreement</h2>
                    <MspForm action="contract" orgId={org.id}>
                      <label>
                        Plan
                        <Select name="plan" options={planNames} initial={p} />
                      </label>
                      <label>
                        Start date
                        <input
                          type="date"
                          required
                          name="start"
                          defaultValue={org.contractStart?.toISOString().slice(0, 10)}
                        />
                      </label>
                      <label>
                        Term (months)
                        <input
                          type="number"
                          name="months"
                          min="1"
                          max="36"
                          defaultValue={org.contractMonths}
                        />
                      </label>
                      <label>
                        Active
                        <YesNo name="active" yes={org.active} />
                      </label>
                    </MspForm>
                  </section>
                )}
                {tab === "Assets" && (
                  <>
                    <section className="panel stack">
                      <h2>Locations</h2>
                      {org.branches.map((b) => (
                        <div key={b.id} className="msp-record">
                          <strong>{b.name}</strong>
                          <p>
                            {b.address} · {b.zone}
                          </p>
                        </div>
                      ))}
                      {manager && (
                        <details>
                          <summary>Add location</summary>
                          <MspForm action="branch" orgId={org.id}>
                            <label>
                              Name
                              <input name="name" required />
                            </label>
                            <label>
                              Address
                              <input name="address" required />
                            </label>
                            <label>
                              Travel zone
                              <Select name="zone" options={zoneNames} />
                            </label>
                          </MspForm>
                        </details>
                      )}
                    </section>
                    <section className="panel stack">
                      <h2>Device inventory</h2>
                      {org.assets.map((a) => (
                        <div className="msp-record" key={a.id}>
                          <h3>
                            {a.name} · {a.kind}
                          </h3>
                          <p>
                            {a.serial || "No serial"} · {a.covered ? "Covered" : "Not covered"} ·{" "}
                            {a.monitoring}
                          </p>
                          {manager && (
                            <MspForm action="asset-update" orgId={org.id}>
                              <Hidden record={a.id} />
                              <label>
                                Covered
                                <YesNo name="covered" yes={a.covered} />
                              </label>
                              <label>
                                Monitoring status
                                <Select
                                  name="monitoring"
                                  options={[
                                    "Not configured",
                                    "Healthy",
                                    "Attention required",
                                    "Offline",
                                  ]}
                                  initial={a.monitoring}
                                />
                              </label>
                            </MspForm>
                          )}
                        </div>
                      ))}
                      {manager && (
                        <details>
                          <summary>Add device</summary>
                          <MspForm action="asset" orgId={org.id}>
                            <label>
                              Device name
                              <input name="name" required />
                            </label>
                            <label>
                              Type
                              <Select name="kind" options={assetKinds} />
                            </label>
                            <label>
                              Serial / ID
                              <input name="serial" />
                            </label>
                            <label>
                              Location
                              <select name="branchId">
                                <option value="0">Unassigned</option>
                                {org.branches.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label>
                              Covered
                              <YesNo name="covered" />
                            </label>
                            <label>
                              Monitoring
                              <Select
                                name="monitoring"
                                options={[
                                  "Not configured",
                                  "Healthy",
                                  "Attention required",
                                  "Offline",
                                ]}
                              />
                            </label>
                          </MspForm>
                        </details>
                      )}
                      {!org.assets.length && <Empty text="No devices recorded." />}
                    </section>
                  </>
                )}
                {tab === "Members" && (
                  <section className="panel stack">
                    <h2>Company members</h2>
                    {org.users.map((u) => (
                      <div className="msp-line" key={u.id}>
                        <span>
                          {u.name} · {u.email}
                        </span>
                        <span>{u.role}</span>
                      </div>
                    ))}
                    <p>Create accounts in Users & roles, then link them here.</p>
                    <MspForm action="member" orgId={org.id} button="Link member">
                      <label>
                        Account
                        <select name="userId" required>
                          <option value="">Select account</option>
                          {people.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name} ({u.email})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Company role
                        <Select name="role" options={["client", "client_admin", "approver"]} />
                      </label>
                    </MspForm>
                  </section>
                )}
                {tab === "Visits" && (
                  <section className="panel stack">
                    <h2>Onsite dispatch</h2>
                    <p>
                      {included / 60} of {plans[p].onsite} included hours used this month. Travel
                      charges are separate.
                    </p>
                    {visits.map((v) => (
                      <div key={v.id} className="msp-record">
                        <h3>
                          Visit #{v.id} · {v.status}
                        </h3>
                        <p>
                          <Link href={"/tickets/" + v.ticketId}>Ticket #{v.ticketId}</Link> ·{" "}
                          {v.technician} · {date(v.scheduledAt, true)} Belize time
                        </p>
                        <p>
                          {v.zone} · {v.minutes} minutes · Included {v.includedMinutes} min ·{" "}
                          {money(v.labourCents + v.travelCents)}
                        </p>
                        {field && v.status === "Scheduled" && (
                          <MspForm action="complete" orgId={org.id} button="Complete visit">
                            <Hidden record={v.id} />
                            <label>
                              Actual start (Belize time)
                              <input type="datetime-local" name="actualStart" required />
                            </label>
                            <label>
                              Actual minutes
                              <input name="minutes" type="number" min="1" max="1440" required />
                            </label>
                            <label>
                              After hours
                              <YesNo name="afterHours" yes={false} />
                            </label>
                          </MspForm>
                        )}
                      </div>
                    ))}
                    {manager && (
                      <details>
                        <summary>Schedule visit</summary>
                        <MspForm action="schedule" orgId={org.id} button="Schedule">
                          <label>
                            Ticket
                            <select name="ticketId" required>
                              <option value="">Select ticket</option>
                              {tickets.map((t) => (
                                <option key={t.id} value={t.id}>
                                  #{t.id} {t.subject}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Belize local date and time
                            <input name="scheduledAt" type="datetime-local" required />
                          </label>
                          <label>
                            Technician
                            <input name="technician" required />
                          </label>
                          <label>
                            Travel zone
                            <Select name="zone" options={zoneNames} />
                          </label>
                        </MspForm>
                      </details>
                    )}
                  </section>
                )}
                {tab === "Work orders" && (
                  <section className="panel stack">
                    <h2>Professional services</h2>
                    <p>
                      Plan discount: {plans[p].discount}%. Enter the final quoted amount after
                      discount and before GST.
                    </p>
                    {orders.map((w) => (
                      <div key={w.id} className="msp-record">
                        <h3>
                          {w.title} · {money(w.amountCents)}
                        </h3>
                        <p>{w.description}</p>
                        <p>{w.status}</p>
                        {w.status === "Awaiting approval" &&
                          (user.role === "admin" ||
                            ["client_admin", "approver"].includes(user.role)) && (
                            <MspForm action="approve" orgId={org.id} button="Record decision">
                              <Hidden record={w.id} />
                              <Select name="status" options={["Approved", "Declined"]} />
                            </MspForm>
                          )}
                        {manager && w.status === "Approved" && (
                          <MspForm action="work-complete" orgId={org.id} button="Mark completed">
                            <Hidden record={w.id} />
                          </MspForm>
                        )}
                      </div>
                    ))}
                    {sales && (
                      <details>
                        <summary>Create service quote</summary>
                        <MspForm action="work" orgId={org.id}>
                          <label>
                            Service
                            <input name="title" required />
                          </label>
                          <label>
                            Scope
                            <textarea name="description" required />
                          </label>
                          <label>
                            Quoted amount (BZD)
                            <input name="amount" type="number" step=".01" min="0" required />
                          </label>
                        </MspForm>
                      </details>
                    )}
                  </section>
                )}
                {tab === "Invoices" && (
                  <section className="panel stack">
                    <h2>Invoices</h2>
                    <p>
                      {missed} missed critical response targets this month.{" "}
                      {missed >= 2
                        ? "Proposed credit: " +
                          money(Math.round(monthly(p, counts[0], counts[1], counts[2]) * 0.1)) +
                          " (review before issuing)."
                        : "No proposed critical response credit."}
                    </p>
                    {finance && (
                      <MspForm action="invoice" orgId={org.id} button="Issue monthly invoice">
                        <label>
                          Billing month
                          <input name="period" type="month" defaultValue={period} required />
                        </label>
                        <label>
                          Approved service credit (BZD)
                          <input name="credit" type="number" step=".01" min="0" defaultValue="0" />
                        </label>
                      </MspForm>
                    )}
                    {invoices.map((inv) => (
                      <article className="msp-record" key={inv.id}>
                        <div className="between">
                          <h3>
                            Invoice #{inv.id} · {inv.period}
                          </h3>
                          <span className="msp-pill">{inv.status}</span>
                        </div>
                        <p>Due {date(inv.dueAt)}</p>
                        {(inv.lines as { description: string; cents: number }[]).map((line, i) => (
                          <div className="msp-line" key={i}>
                            <span>{line.description}</span>
                            <span>{money(line.cents)}</span>
                          </div>
                        ))}
                        <div className="msp-line">
                          <span>GST</span>
                          <span>{money(inv.gstCents)}</span>
                        </div>
                        <div className="msp-line">
                          <strong>Total</strong>
                          <strong>{money(inv.totalCents)}</strong>
                        </div>
                        {finance && inv.status === "Issued" && (
                          <MspForm action="paid" orgId={org.id} button="Record payment">
                            <Hidden record={inv.id} />
                          </MspForm>
                        )}
                      </article>
                    ))}
                    {!invoices.length && <Empty text="No invoices issued." />}
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </>
  )
}
