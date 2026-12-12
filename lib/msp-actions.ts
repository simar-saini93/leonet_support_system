"use server"
import { db } from "./db"
import { viewer } from "./session"
import { allow, isClient } from "./policy"
import { z } from "zod"
import { revalidatePath } from "next/cache"
import {
  planNames,
  plans,
  monthly,
  onboarding,
  assetKinds,
  zoneNames,
  periodOf,
  periodBounds,
  onsiteCharge,
  type Plan,
} from "./plans"
import { InputError } from "./files"
import { sendMail } from "./mail"
import { configuredHolidays } from "./sla"
const id = z.coerce.number().int().positive().max(2147483647)
const count = z.coerce.number().int().min(0).max(10000)
const name = z.string().trim().min(2).max(150)
const email = z.email().max(191).toLowerCase()
const notes = z.string().trim().max(4000)
const plan = z.enum(planNames)
const months = z.coerce.number().int().min(1).max(36)
const price = z.coerce
  .number()
  .finite()
  .min(0)
  .max(1000000)
  .transform((n) => Math.round(n * 100))
const period = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/)
function check(v: unknown, msg = "Access denied."): asserts v {
  if (!v) throw new InputError(msg)
}
const quoteSchema = z.object({
  company: name,
  contact: name,
  email,
  plan,
  endUsers: count,
  network: count,
  servers: count,
  months,
  notes,
})
export async function requestQuote(form: FormData) {
  try {
    check(!form.get("website"), "Request rejected.")
    const input = quoteSchema.parse(Object.fromEntries(form))
    await db.$transaction(
      async (tx) => {
        check(
          (await tx.quoteRequest.count({
            where: { createdAt: { gte: new Date(Date.now() - 3600000) } },
          })) < 100,
          "Too many requests. Try again later.",
        )
        check(
          (await tx.quoteRequest.count({
            where: { email: input.email, createdAt: { gte: new Date(Date.now() - 3600000) } },
          })) < 3,
          "Please try again later.",
        )
        await tx.quoteRequest.create({
          data: {
            ...input,
            monthlyCents: monthly(input.plan, input.endUsers, input.network, input.servers),
            onboardingCents: onboarding(input.plan, input.months),
          },
        })
      },
      { isolationLevel: "Serializable" },
    )
    return {
      success: "Your enquiry has been received. Our team will contact you to confirm your quote.",
    }
  } catch (e) {
    return {
      error:
        e instanceof z.ZodError
          ? e.issues[0].message
          : e instanceof InputError
            ? e.message
            : "Unable to submit your request. Please try again.",
    }
  }
}
export async function mspAction(form: FormData) {
  try {
    const actor = await viewer()
    check(actor)
    const f = Object.fromEntries(form)
    const action = String(f.action)
    const orgId = id.parse(f.orgId)
    const manager = allow(actor, ["admin", "operations"])
    const commercial = allow(actor, ["admin", "operations", "sales"])
    const finance = allow(actor, ["admin", "finance"])
    const field = allow(actor, ["admin", "operations", "field"])
    await db.$transaction(
      async (tx) => {
        // Re-read membership and role under the transaction for authorization.
        const current = await tx.user.findFirst({ where: { id: actor.id, banned: false } })
        check(
          current && current.role === actor.role && current.organizationId === actor.organizationId,
        )
        if (action === "company") {
          check(commercial)
          await tx.organization.create({
            data: {
              name: name.parse(f.name),
              email: email.parse(f.email),
              plan: plan.parse(f.plan),
            },
          })
          return
        }
        if (action === "quote") {
          check(commercial)
          await tx.quoteRequest.update({
            where: { id: id.parse(f.record) },
            data: { status: z.enum(["New", "Contacted", "Accepted", "Declined"]).parse(f.status) },
          })
          return
        }
        const org = await tx.organization.findUnique({ where: { id: orgId } })
        check(org, "Company unavailable.")
        if (isClient(actor)) check(actor.organizationId === orgId)
        if (action === "contract") {
          check(commercial)
          const start = z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .parse(f.start)
          const contractStart = new Date(start + "T06:00:00Z")
          check(!isNaN(+contractStart), "Invalid start date.")
          await tx.organization.update({
            where: { id: orgId },
            data: {
              plan: plan.parse(f.plan),
              active: f.active === "yes",
              contractStart,
              contractMonths: months.parse(f.months),
            },
          })
        } else if (action === "member") {
          check(actor.role === "admin")
          const user = await tx.user.findUnique({
            where: { id: z.string().max(191).parse(f.userId) },
          })
          check(user && isClient(user), "Select a client account.")
          check(
            !user.organizationId || user.organizationId === orgId,
            "Existing company members must be removed by an administrator before reassignment.",
          )
          await tx.user.update({
            where: { id: user.id },
            data: {
              organizationId: orgId,
              role: z.enum(["client", "client_admin", "approver"]).parse(f.role),
            },
          })
          await tx.session.deleteMany({ where: { userId: user.id } })
        } else if (action === "branch") {
          check(manager)
          await tx.branch.create({
            data: {
              organizationId: orgId,
              name: name.parse(f.name),
              address: name.parse(f.address),
              zone: z
                .enum(zoneNames as [(typeof zoneNames)[number], ...typeof zoneNames])
                .parse(f.zone),
            },
          })
        } else if (action === "asset") {
          check(manager)
          const branchId = z.coerce.number().int().nonnegative().parse(f.branchId) || null
          if (branchId)
            check(
              await tx.branch.findFirst({ where: { id: branchId, organizationId: orgId } }),
              "Invalid branch.",
            )
          await tx.asset.create({
            data: {
              organizationId: orgId,
              branchId,
              name: name.parse(f.name),
              kind: z.enum(assetKinds).parse(f.kind),
              serial: z.string().max(150).parse(f.serial) || null,
              covered: f.covered === "yes",
              monitoring: z
                .enum(["Not configured", "Healthy", "Attention required", "Offline"])
                .parse(f.monitoring),
            },
          })
        } else if (action === "asset-update") {
          check(manager)
          const result = await tx.asset.updateMany({
            where: { id: id.parse(f.record), organizationId: orgId },
            data: {
              covered: f.covered === "yes",
              monitoring: z
                .enum(["Not configured", "Healthy", "Attention required", "Offline"])
                .parse(f.monitoring),
            },
          })
          check(result.count)
        } else if (action === "schedule") {
          check(manager)
          const ticket = await tx.ticket.findFirst({
            where: { id: id.parse(f.ticketId), organizationId: orgId },
          })
          check(ticket, "Ticket belongs to another company.")
          const local = z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
            .parse(f.scheduledAt)
          const scheduledAt = new Date(local + "-06:00")
          check(!isNaN(+scheduledAt), "Invalid appointment.")
          await tx.visit.create({
            data: {
              organizationId: orgId,
              ticketId: ticket.id,
              scheduledAt,
              technician: name.parse(f.technician),
              zone: z
                .enum(zoneNames as [(typeof zoneNames)[number], ...typeof zoneNames])
                .parse(f.zone),
            },
          })
        } else if (action === "complete") {
          check(field)
          const v = await tx.visit.findFirst({
            where: { id: id.parse(f.record), organizationId: orgId, status: "Scheduled" },
          })
          check(v, "Visit is unavailable.")
          const now = new Date(),
            actual = z
              .string()
              .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
              .parse(f.actualStart),
            started = new Date(actual + "-06:00")
          check(!isNaN(+started) && started <= now, "Invalid visit start.")
          const local = new Date(started.getTime() - 6 * 3600000),
            day = local.getUTCDay(),
            hour = local.getUTCHours() + local.getUTCMinutes() / 60
          const holiday = configuredHolidays().includes(local.toISOString().slice(0, 10))
          const after =
            day === 0 ||
            holiday ||
            hour < 8 ||
            hour >= (day === 6 ? 12 : 17) ||
            f.afterHours === "yes"
          const mins = z.coerce.number().int().min(1).max(1440).parse(f.minutes)
          const used = await tx.visit.aggregate({
            where: {
              organizationId: orgId,
              status: "Completed",
              completedAt: periodBounds(periodOf(now)),
            },
            _sum: { includedMinutes: true },
          })
          const p = plan.parse(org.plan)
          const charges = onsiteCharge(
            p,
            mins,
            used._sum.includedMinutes || 0,
            v.zone as (typeof zoneNames)[number],
            after,
            day === 0 || holiday,
            org.active,
          )
          await tx.visit.update({
            where: { id: v.id },
            data: { ...charges, minutes: mins, completedAt: now, status: "Completed" },
          })
        } else if (action === "work") {
          check(commercial)
          await tx.workOrder.create({
            data: {
              organizationId: orgId,
              title: name.parse(f.title),
              description: notes.parse(f.description),
              amountCents: price.parse(f.amount),
            },
          })
        } else if (action === "approve") {
          check(actor.role === "admin" || ["client_admin", "approver"].includes(actor.role))
          const status = z.enum(["Approved", "Declined"]).parse(f.status)
          const result = await tx.workOrder.updateMany({
            where: { id: id.parse(f.record), organizationId: orgId, status: "Awaiting approval" },
            data: { status, approvedAt: status === "Approved" ? new Date() : null },
          })
          check(result.count, "This quote has already been reviewed.")
        } else if (action === "work-complete") {
          check(manager)
          check(
            (
              await tx.workOrder.updateMany({
                where: { id: id.parse(f.record), organizationId: orgId, status: "Approved" },
                data: { status: "Completed" },
              })
            ).count,
            "Approve work before completion.",
          )
        } else if (action === "invoice") {
          check(finance)
          check(
            org.active && org.contractStart && org.contractStart <= new Date(),
            "Activate a current contract first.",
          )
          const billing = period.parse(f.period),
            bounds = periodBounds(billing)
          check(
            billing === periodOf(new Date()),
            "Generate the current Belize month's invoice only.",
          )
          check(
            !(await tx.invoice.findUnique({
              where: { organizationId_period: { organizationId: orgId, period: billing } },
            })),
            "This month already has an invoice.",
          )
          const p = plan.parse(org.plan),
            rates = plans[p]
          const assets = await tx.asset.groupBy({
            by: ["kind"],
            where: { organizationId: orgId, covered: true },
            _count: true,
          })
          const num = (kind: string) => assets.find((a) => a.kind === kind)?._count || 0
          const lines = [
            { description: p + " monthly base", cents: rates.base * 100 },
            ...assetKinds.map((kind) => ({
              description: kind + " nodes × " + num(kind),
              cents:
                num(kind) *
                100 *
                (kind === "End-user"
                  ? rates.endUser
                  : kind === "Network"
                    ? rates.network
                    : rates.server),
            })),
          ]
          if (periodOf(org.contractStart) === billing && onboarding(p, org.contractMonths))
            lines.push({
              description: "One-time onboarding",
              cents: onboarding(p, org.contractMonths),
            })
          const visits = await tx.visit.findMany({
            where: {
              organizationId: orgId,
              status: "Completed",
              invoiceId: null,
              completedAt: { lt: bounds.lt },
            },
          })
          const work = await tx.workOrder.findMany({
            where: { organizationId: orgId, status: "Completed", invoiceId: null },
          })
          for (const v of visits)
            lines.push({
              description: "Onsite visit #" + v.id,
              cents: v.labourCents + v.travelCents,
            })
          for (const w of work) lines.push({ description: w.title, cents: w.amountCents })
          const subtotal = lines.reduce((n, x) => n + x.cents, 0)
          check(subtotal <= 1000000000, "Invoice exceeds supported limit.")
          const credit = price.parse(f.credit || "0")
          check(credit <= subtotal, "Credit cannot exceed invoice subtotal.")
          if (credit) lines.push({ description: "Approved service credit", cents: -credit })
          const subtotalCents = subtotal - credit,
            gstRate = z.coerce
              .number()
              .min(0)
              .max(100)
              .parse(process.env.INVOICE_GST_PERCENT || "12.5"),
            gstCents = Math.round((subtotalCents * gstRate) / 100)
          const invoice = await tx.invoice.create({
            data: {
              organizationId: orgId,
              period: billing,
              lines,
              subtotalCents,
              gstCents,
              totalCents: subtotalCents + gstCents,
              dueAt: new Date(Date.now() + 15 * 86400000),
            },
          })
          await tx.visit.updateMany({
            where: { id: { in: visits.map((x) => x.id) } },
            data: { invoiceId: invoice.id },
          })
          await tx.workOrder.updateMany({
            where: { id: { in: work.map((x) => x.id) } },
            data: { invoiceId: invoice.id },
          })
        } else if (action === "paid") {
          check(finance)
          check(
            (
              await tx.invoice.updateMany({
                where: { id: id.parse(f.record), organizationId: orgId, status: "Issued" },
                data: { status: "Paid", paidAt: new Date() },
              })
            ).count,
            "Invoice unavailable.",
          )
        } else throw new InputError("Unknown operation.")
        await tx.audit.create({
          data: { actorId: actor.id, target: "organization:" + orgId, action },
        })
      },
      { isolationLevel: "Serializable" },
    )
    revalidatePath("/workspace")
    return { success: "Saved successfully." }
  } catch (e) {
    return {
      error:
        e instanceof z.ZodError
          ? e.issues[0].message
          : e instanceof InputError
            ? e.message
            : "Operation failed. Refresh and try again.",
    }
  }
}
