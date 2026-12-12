import { test } from "node:test"
import assert from "node:assert/strict"
import { scope, can, messageScope } from "../lib/policy"
import { safeNext, ticketForm, replyStatus, identifier, inviteForm } from "../lib/schema"
import { attachments, InputError } from "../lib/files"
const client = { role: "client", id: "example" }
test("Client query must include requester and public visibility", () => {
  assert.deepEqual(scope(client), { requesterId: "example", organizationId: null })
  assert.deepEqual(messageScope(client), { internal: false })
  assert.equal(can(client, "note"), false)
  assert.equal(can(client, "manage"), false)
})
test("Agent and admin can manage all tickets", () => {
  for (const role of ["agent", "admin"]) {
    const staff = { role, id: "test" }
    assert.deepEqual(scope(staff), {})
    assert.deepEqual(messageScope(staff), {})
    assert.equal(can(staff, "manage"), true)
  }
})
test("An unknown role fails closed", () => {
  assert.throws(() => scope({ ...client, role: "unknown" }))
  assert.equal(can({ ...client, role: "constructor" }, "manage"), false)
})
test("Return paths stay inside the portal", () => {
  assert.equal(safeNext("/tickets/new"), "/tickets/new")
  for (const url of [
    "//example.com",
    "/tickets/../users",
    "javascript:alert(1)",
    "/tickets/new?redirect=evil",
  ])
    assert.equal(safeNext(url), "/tickets")
})
test("Ticket data is trimmed and constrained", () => {
  const data = {
    subject: " A printer ",
    body: "It is offline.",
    category: "Hardware",
    priority: "HIGH",
  }
  assert.equal(ticketForm.parse(data).subject, "A printer")
  for (const invalid of [
    { category: "Other option" },
    { body: "   " },
    { priority: "urgent" },
    { subject: "X".repeat(161) },
  ])
    assert.equal(ticketForm.safeParse({ ...data, ...invalid }).success, false)
  for (const id of [0, -1, 1.5, 2147483648]) assert.equal(identifier.safeParse(id).success, false)
  assert.equal(
    inviteForm.safeParse({ role: "root", name: "Test", email: "test@example.test" }).success,
    false,
  )
})
test("Replies advance and reopen tickets, notes preserve status", () => {
  assert.equal(replyStatus("IN_PROGRESS", true, false), "AWAITING_REPLY")
  assert.equal(replyStatus("AWAITING_REPLY", false, false), "IN_PROGRESS")
  assert.equal(replyStatus("RESOLVED", false, false), "OPEN")
  assert.equal(replyStatus("RESOLVED", true, true), "RESOLVED")
})
test("Disallow mismatched attachment types, too many files and oversized payloads", async () => {
  for (const [count, size, name] of [
    [1, 50, "file.png"],
    [4, 50, "file.pdf"],
    [1, 4194304, "file.pdf"],
  ] as const) {
    const f = new FormData()
    for (let i = 0; i < count; i++)
      f.append("files", new File(["%PDF-", new Uint8Array(size)], name))
    await assert.rejects(attachments(f), InputError)
  }
})
test("Sanitize a download filename", async () => {
  const f = new FormData()
  f.append("files", new File(["%PDF-1.4"], 'a"b.pdf'))
  const [file] = await attachments(f)
  assert.equal(file.name, "a_b.pdf")
  assert.equal(file.mime, "application/pdf")
})

test("Attachment labels are ordered, trimmed, optional and bounded", async () => {
  const f = new FormData()
  f.append("files", new File(["%PDF-1.4"], "document.pdf"))
  f.append("files", new File(["plain log"], "errors.log"))
  f.append("fileLabels", "  Setup notes  ")
  f.append("fileLabels", "")
  const results = await attachments(f)
  assert.deepEqual(
    results.map((a) => [a.mime, a.label]),
    [
      ["application/pdf", "Setup notes"],
      ["text/plain", null],
    ],
  )
  f.append("fileLabels", "extra")
  await assert.rejects(attachments(f), InputError)
  f.delete("fileLabels")
  f.append("fileLabels", "x".repeat(101))
  f.append("fileLabels", "")
  await assert.rejects(attachments(f), InputError)
})
test("Reject non-UTF-8 and binary text attachments", async () => {
  for (const bytes of [new Uint8Array([0, 1, 2]), new Uint8Array([255, 254])]) {
    const f = new FormData()
    f.append("files", new File([bytes], "binary.txt"))
    await assert.rejects(attachments(f), InputError)
  }
})

import { monthly, onboarding, onsiteCharge } from "../lib/plans"
import { responseDeadline, slaState } from "../lib/sla"
test("MSP recurring prices match proposal examples", () => {
  assert.equal(monthly("Essential", 10, 0, 0), 100000)
  assert.equal(monthly("Business", 10, 0, 0), 165000)
  assert.equal(monthly("Premium", 10, 0, 0), 250000)
  assert.equal(monthly("Business", 10, 3, 1), 193500)
  assert.equal(onboarding("Business", 12), 0)
  assert.equal(onboarding("Business", 6), 75000)
})
test("SLA deadlines follow Belize business hours", () => {
  const friday = new Date("2026-12-11T22:00:00Z")
  assert.equal(
    responseDeadline("Premium", "CRITICAL", friday).toISOString(),
    "2026-12-11T22:30:00.000Z",
  )
  assert.equal(
    responseDeadline("Business", "MEDIUM", friday).toISOString(),
    "2026-12-12T17:00:00.000Z",
  )
  assert.equal(
    responseDeadline("Business", "MEDIUM", friday, ["2026-12-12"]).toISOString(),
    "2026-12-14T17:00:00.000Z",
  )
  assert.equal(slaState(friday, null, new Date("2026-12-11T22:01:00Z")), "Overdue")
})
test("Onsite included hours, trip fees, and holiday rates", () => {
  assert.deepEqual(onsiteCharge("Business", 90, 60, "Belize District", false), {
    includedMinutes: 60,
    labourCents: 11000,
    travelCents: 4000,
  })
  assert.equal(onsiteCharge("Premium", 30, 0, "Belize City", true, true).labourCents, 48000)
  assert.equal(
    onsiteCharge("Essential", 30, 0, "Belize City", false, false, false).labourCents,
    15000,
  )
})
test("Company access includes only authorized organization or legacy own data", () => {
  const u = { id: "u", role: "client_admin", organizationId: 7 }
  assert.deepEqual(scope(u), {
    OR: [{ organizationId: 7 }, { requesterId: "u", organizationId: null }],
  })
  assert.equal(can({ id: "f", role: "finance" }, "manage"), false)
  assert.equal(can({ id: "f", role: "finance" }, "create"), false)
})
