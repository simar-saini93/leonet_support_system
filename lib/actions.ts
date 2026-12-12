"use server"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { auth, origin } from "./auth"
import { db } from "./db"
import { scope, can, isClient } from "./policy"
import { attachments, InputError } from "./files"
import { viewer } from "./session"
import {
  ticketForm,
  replyForm,
  replyStatus,
  editForm,
  inviteForm,
  accountForm,
  identifier,
} from "./schema"
import { responseDeadline, configuredHolidays } from "./sla"
import { planNames, type Plan } from "./plans"
import { sendMail } from "./mail"
import type { Prisma } from "@/generated/prisma/client"

type Tx = Prisma.TransactionClient
type Result = { error?: string; url?: string; success?: string }
function check(ok: unknown, message = "You don’t have permission to do that."): asserts ok {
  if (!ok) throw new InputError(message)
}
async function notify(
  tx: Tx,
  actor: string,
  ticket: { id: number; requesterId: string; assigneeId: string | null },
  label: string,
  staffOnly = false,
  emailTargets?: Set<string>,
) {
  const recipients = await tx.user.findMany({
    where: {
      role: { in: ["admin", "agent", "operations", "field"] },
      banned: false,
      ...(ticket.assigneeId ? { id: ticket.assigneeId } : {}),
    },
    select: { id: true },
  })
  const ids = new Set(recipients.map((r) => r.id))
  if (!staffOnly) ids.add(ticket.requesterId)
  ids.delete(actor)
  if (ids.size && emailTargets) {
    const users = await tx.user.findMany({
      where: { id: { in: [...ids] }, banned: false },
      select: { email: true },
    })
    for (const u of users) emailTargets.add(u.email)
  }
  if (ids.size)
    await tx.notice.createMany({
      data: Array.from(ids, (userId) => ({ userId, ticketId: ticket.id, label })),
    })
}
const conflict = "This ticket changed. Refresh the page and try again."
async function sendInvite(email: string) {
  try {
    await auth.api.requestPasswordReset({ body: { email, redirectTo: origin + "/sign-in" } })
  } catch {
    throw new InputError(
      "Account saved, but the email failed. Check mail settings and resend the invite.",
    )
  }
}
export async function perform(form: FormData): Promise<Result> {
  try {
    const actor = await viewer()
    check(actor, "Your session expired. Please sign in again.")
    const fields = Object.fromEntries(form)
    const actorId = actor.id
    const staff = can(actor, "manage")
    const action = fields.action
    let url: string | undefined, success: string | undefined
    const emailTargets = new Set<string>()
    if (action === "create") {
      check(can(actor, "create"))
      const { body, assetId, ...input } = ticketForm.parse(fields)
      const files = await attachments(form)
      const ticket = await db.$transaction(async (tx) => {
        const organizationId =
          can(actor, "queue") && Number(fields.organizationId) > 0
            ? identifier.parse(fields.organizationId)
            : actor.organizationId
        const org = organizationId
          ? await tx.organization.findUnique({ where: { id: organizationId } })
          : null
        check(!organizationId || org, "Company not found.")
        if (assetId)
          check(
            await tx.asset.findFirst({
              where: { id: assetId, organizationId: organizationId ?? -1, covered: true },
            }),
            "Choose a covered device for this company.",
          )
        const now = new Date()
        const plan =
          org?.active &&
          org.contractStart &&
          org.contractStart <= now &&
          planNames.includes(org.plan as Plan)
            ? (org.plan as Plan)
            : null
        const created = await tx.ticket.create({
          data: {
            ...input,
            requesterId: actorId,
            organizationId: organizationId ?? null,
            assetId: assetId || null,
            planSnapshot: plan,
            responseDue: plan
              ? responseDeadline(plan, input.priority, now, configuredHolidays())
              : null,
            createdAt: now,
            messages: { create: { authorId: actorId, body, files: { create: files } } },
          },
        })
        await notify(tx, actorId, created, "New ticket", false, emailTargets)
        return created
      })
      url = "/tickets/" + ticket.id
    } else if (action === "reply") {
      check(can(actor, "create") || staff)
      const { body, id, kind } = replyForm.parse(fields)
      const internal = kind === "internal"
      check(!internal || can(actor, "note"))
      const files = await attachments(form)
      await db.$transaction(async (tx) => {
        const ticket = await tx.ticket.findFirst({ where: { id, ...scope(actor) } })
        check(ticket, "Ticket not found.")
        const status = replyStatus(ticket.status, staff, internal)
        const change = await tx.ticket.updateMany({
          where: { id, version: ticket.version },
          data: {
            status,
            version: { increment: 1 },
            resolvedAt: status === "RESOLVED" ? ticket.resolvedAt : null,
            ...(staff && !internal && !ticket.firstResponseAt
              ? { firstResponseAt: new Date() }
              : {}),
          },
        })
        check(change.count, conflict)
        await tx.message.create({
          data: { authorId: actorId, ticketId: id, internal, body, files: { create: files } },
        })
        await notify(
          tx,
          actorId,
          ticket,
          internal ? "Internal note" : "New reply",
          internal,
          emailTargets,
        )
      })
      success = internal ? "Private note added." : "Reply sent."
    } else if (action === "respond") {
      check(staff)
      const id = identifier.parse(fields.id)
      await db.ticket.updateMany({
        where: { id, ...scope(actor), firstResponseAt: null, status: { not: "RESOLVED" } },
        data: { firstResponseAt: new Date(), status: "IN_PROGRESS", version: { increment: 1 } },
      })
      success = "Response started."
    } else if (action === "edit" || action === "resolve") {
      const id = identifier.parse(fields.id)
      const version = z.coerce.number().int().nonnegative().parse(fields.version)
      const input = action === "edit" ? editForm.parse(fields) : null
      check((staff || can(actor, "create")) && (!input || staff))
      // Compare the displayed revision inside the transaction. A stale form must never overwrite a newer reply.
      await db.$transaction(async (tx) => {
        const current = await tx.ticket.findFirst({ where: { id, version, ...scope(actor) } })
        check(current, conflict)
        const assigneeId = input ? input.assigneeId || null : current.assigneeId
        if (assigneeId)
          check(
            await tx.user.findFirst({
              where: {
                id: assigneeId,
                banned: false,
                role: { in: ["admin", "agent", "operations", "field"] },
              },
            }),
            "Choose an active support agent.",
          )
        const status = input?.status ?? "RESOLVED"
        const priority = input?.priority ?? current.priority
        const changed = await tx.ticket.updateMany({
          where: { id, version },
          data: {
            assigneeId,
            status,
            priority,
            ...(current.planSnapshot && !current.firstResponseAt && priority !== current.priority
              ? {
                  responseDue: responseDeadline(
                    current.planSnapshot as Plan,
                    priority,
                    current.createdAt,
                    configuredHolidays(),
                  ),
                }
              : {}),
            resolvedAt: status === "RESOLVED" ? (current.resolvedAt ?? new Date()) : null,
            version: { increment: 1 },
          },
        })
        check(changed.count, conflict)
        await tx.audit.create({
          data: {
            actorId,
            target: "ticket:" + id,
            action: [status, priority, assigneeId || "unassigned"].join(" "),
          },
        })
        await notify(
          tx,
          actorId,
          { ...current, assigneeId },
          status === "RESOLVED" ? "Ticket resolved" : "Ticket updated",
          false,
          emailTargets,
        )
      })
      success = "Ticket updated."
    } else if (action === "invite") {
      check(actor.role === "admin")
      const input = inviteForm.parse(fields)
      check(
        !(await db.user.findUnique({ where: { email: input.email } })),
        "This email already has an account.",
      )
      const { user } = await auth.api.createUser({ body: input })
      await db.audit.create({ data: { actorId, target: user.id, action: "Invited " + input.role } })
      await sendInvite(input.email)
      success = "Invitation sent."
    } else if (action === "account") {
      check(actor.role === "admin")
      const { id, role, state } = accountForm.parse(fields)
      check(id !== actorId, "You can’t change your own access.")
      if (state === "resend") {
        const user = await db.user.findFirst({ where: { id, banned: false, emailVerified: false } })
        check(user, "This invitation is no longer pending.")
        await sendInvite(user.email)
        success = "Invitation sent."
      } else {
        const banned = state === "disabled"
        await db.$transaction(
          async (tx) => {
            check(await tx.user.findFirst({ where: { id: actorId, role: "admin", banned: false } }))
            const user = await tx.user.findUnique({ where: { id } })
            check(user && user.id !== actorId)
            await tx.user.update({
              where: { id },
              data: {
                role,
                banned,
                ...(!["client", "client_admin", "approver"].includes(role)
                  ? { organizationId: null }
                  : {}),
              },
            })
            // Require a fresh login after permission changes.
            await tx.session.deleteMany({ where: { userId: id } })
            if (banned || !["admin", "agent", "operations", "field"].includes(role)) {
              await tx.ticket.updateMany({
                where: { assigneeId: id },
                data: { assigneeId: null, version: { increment: 1 } },
              })
              await tx.notice.deleteMany({ where: { userId: id } })
            }
            await tx.audit.create({ data: { actorId, target: id, action: state + " " + role } })
          },
          { isolationLevel: "Serializable" },
        )
        success = "Access updated."
      }
    } else if (action === "seen") {
      await db.notice.updateMany({ where: { userId: actorId, seen: false }, data: { seen: true } })
    } else throw new InputError("Unknown action.")
    if (process.env.RESEND_API_KEY && emailTargets.size) {
      const ticketId = action === "create" ? Number(url?.split("/").pop()) : Number(fields.id)
      const emails = await Promise.allSettled(
        [...emailTargets].map((email) =>
          sendMail(
            email,
            "Leonet Support ticket update",
            "A support ticket has been updated. Sign in to view it: " +
              origin +
              "/tickets/" +
              ticketId,
          ),
        ),
      )
      if (emails.some((r) => r.status === "rejected"))
        console.warn("One or more ticket email notifications failed. In-app notices were saved.")
    }
    revalidatePath("/", "layout")
    return { url, success }
  } catch (e) {
    if (e instanceof z.ZodError) return { error: e.issues[0].message }
    if (e instanceof InputError) return { error: e.message }
    console.error(
      "Portal operation failed",
      e instanceof Error ? e.name : "unknown",
      e && typeof e === "object" && "code" in e ? e.code : "",
    )
    return { error: "Couldn’t complete this request. Refresh and try again." }
  }
}
