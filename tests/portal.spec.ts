import { test, expect, type Page } from "@playwright/test"
import { createServer } from "node:http"
const run = process.env.TEST_RUN!,
  password = process.env.TEST_PASSWORD!
function makePdf() {
  const stream = "BT /F1 24 Tf 50 100 Td (Printer details) Tj ET"
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 6 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 6 0 R >> >> /Contents 5 0 R >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ]
  let pdf = "%PDF-1.4\n"
  const offsets = objects.map((obj, i) => {
    const start = pdf.length
    pdf += i + 1 + " 0 obj\n" + obj + "\nendobj\n"
    return start
  })
  const xref = pdf.length
  pdf +=
    "xref\n0 " +
    (offsets.length + 1) +
    "\n0000000000 65535 f \n" +
    offsets.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("") +
    "trailer\n<< /Size " +
    (offsets.length + 1) +
    " /Root 1 0 R >>\nstartxref\n" +
    xref +
    "\n%%EOF\n"
  return Buffer.from(pdf)
}
async function login(page: Page, role: string) {
  await page.goto("/sign-in")
  await page.locator("[name=email]").fill(role + run + "@example.test")
  await page.locator("[name=password]").fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL(/\/tickets$/)
}
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}
test("Client ticket, staff assignment, private file, reply and resolution", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")
  await fits(page)
  await page.getByRole("link", { name: "New ticket" }).click()
  await expect(page).toHaveURL(/sign-in/)
  await login(page, "client")
  await page.goto("/tickets/new")
  await fits(page)
  const subject = "Printer offline " + run
  await page.locator("[name=subject]").fill(subject)
  await page.locator("[name=category]").selectOption("Hardware")
  await page.locator("[name=priority]").selectOption("HIGH")
  await page.locator("[name=body]").fill("Unable to print invoices.")
  await page.locator("[name=files]").setInputFiles(["public/ticket.png", "public/lock.png"])
  await page.getByRole("button", { name: "Remove lock.png" }).click()
  await expect(page.getByRole("button", { name: "Preview lock.png" })).toHaveCount(0)
  await page.getByRole("textbox", { name: "Label for ticket.png" }).fill("Draft screenshot")
  await page.getByRole("button", { name: "Preview ticket.png" }).click()
  await expect(page.getByRole("dialog").locator("img")).toBeVisible()
  await page.getByRole("textbox", { name: "Preview label" }).fill("Printer screenshot")
  await page.keyboard.press("Escape")
  await expect(page.getByRole("textbox", { name: "Label for ticket.png" })).toHaveValue(
    "Printer screenshot",
  )
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await page.locator("[name=files]").setInputFiles([
    { name: "details.pdf", mimeType: "application/pdf", buffer: makePdf() },
    {
      name: "diagnostics.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Printer log <script>test</script>"),
    },
  ])
  await page.getByRole("textbox", { name: "Label for details.pdf" }).fill("Setup details")
  await page.getByRole("button", { name: "Preview details.pdf" }).click()
  await expect(page.getByRole("dialog").locator("canvas")).toBeVisible({ timeout: 20000 })
  await page.getByRole("button", { name: "Next", exact: true }).click()
  await expect(page.getByText("Page 2 of 2")).toBeVisible()
  await expect(page.getByRole("dialog").locator("canvas")).toBeVisible({ timeout: 20000 })
  await page.getByRole("button", { name: "Close preview" }).click()
  await page.getByText("Submit ticket").click()
  await expect(page.getByRole("heading", { name: new RegExp(subject) })).toBeVisible()
  await fits(page)
  const url = page.url()
  const attachment = await page
    .getByRole("link", { name: "Download ticket.png" })
    .getAttribute("href")
  const download = await page.request.get(attachment!)
  expect(download.status()).toBe(200)
  expect(download.headers()["content-type"]).toContain("image/png")
  expect(download.headers()["content-disposition"]).toContain("attachment")
  await expect(page.getByText("Printer screenshot")).toBeVisible()
  await expect(page.getByText("Setup details")).toBeVisible()
  await expect(page.getByRole("button", { name: "Preview lock.png" })).toHaveCount(0)
  const imageThumb = page.getByRole("button", { name: "Preview ticket.png" }).locator("img")
  await expect
    .poll(() => imageThumb.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  await page.getByRole("button", { name: "Preview ticket.png" }).click()
  await expect(page.getByRole("dialog").locator("img")).toBeVisible()
  await page.getByRole("button", { name: "Close preview" }).click()
  await page.getByRole("button", { name: "Preview details.pdf" }).click()
  await expect(page.getByRole("dialog").locator("canvas")).toBeVisible({ timeout: 20000 })
  await expect(page.getByText("Page 1 of 2")).toBeVisible()
  await page.getByRole("button", { name: "Close preview" }).click()
  await page.getByRole("button", { name: "Preview diagnostics.txt" }).click()
  await expect(page.locator("dialog pre")).toHaveText("Printer log <script>test</script>")
  await page.getByRole("button", { name: "Close preview" }).click()
  const other = await browser.newPage()
  await login(other, "other")
  await other.goto(url)
  await expect(other.getByText("Page unavailable")).toBeVisible()
  expect((await other.request.get(attachment!)).status()).toBe(404)
  expect(
    (
      await other.request.get(
        (await page.getByRole("link", { name: "Download details.pdf" }).getAttribute("href"))!,
      )
    ).status(),
  ).toBe(404)
  expect(
    (
      await other.request.get(
        (await page.getByRole("link", { name: "Download diagnostics.txt" }).getAttribute("href"))!,
      )
    ).status(),
  ).toBe(404)
  await other.goto("/users")
  await expect(other.getByText("Page unavailable")).toBeVisible()
  const agent = await browser.newPage()
  await login(agent, "agent")
  await agent.getByRole("link", { name: subject }).click()
  await expect(agent.getByRole("heading", { name: "Manage ticket" })).toBeVisible()
  await agent.locator("select[name=status]").selectOption("IN_PROGRESS")
  await agent.locator("select[name=assigneeId]").selectOption({ label: "Test agent " + run })
  await expect(agent.locator("select[name=status]")).toHaveValue("IN_PROGRESS")
  await agent.getByText("Save changes").click()
  await expect(agent.locator(".badge")).toHaveText("In progress")
  await agent.getByRole("button", { name: "Internal note" }).click()
  await agent.locator("textarea").fill("Staff-only discussion")
  await agent.locator("[name=files]").setInputFiles("public/lock.png")
  await agent.getByText("Add note").click()
  await expect(agent.getByText("Staff-only discussion")).toBeVisible()
  const internal = await agent.getByRole("link", { name: "Download lock.png" }).getAttribute("href")
  expect((await page.request.get(internal!)).status()).toBe(404)
  await agent.getByText("Reply to client").click()
  await agent.locator("textarea").fill("Please try again.")
  await agent.getByText("Send reply").click()
  await expect(agent.getByText("Please try again.")).toBeVisible()
  await page.getByText("Mark as resolved").click()
  await expect(page.locator("form [role=alert]")).toContainText("This ticket changed")
  await page.reload()
  await expect(page.getByText("Staff-only discussion")).toHaveCount(0)
  await expect(page.getByText("Please try again.")).toBeVisible()
  await page.locator("textarea").fill("It works now.")
  await page.getByText("Send reply").click()
  await expect(page.getByText("It works now.")).toBeVisible()
  await page.getByText("Mark as resolved").click()
  await expect(page.locator(".badge")).toHaveText("Resolved")
  await page.goto("/tickets")
  await fits(page)
  await page.locator("[name=q]").fill(run)
  await page.getByText("Apply").click()
  await expect(page.getByRole("link", { name: subject })).toBeVisible()
  await page.getByRole("link", { name: subject }).click()
  await page.locator("textarea").fill("It stopped working again.")
  await page.getByText("Reopen & reply").click()
  await expect(page.locator(".badge")).toHaveText("Open")
  await page.getByRole("button", { name: "Account" }).click()
  await page.getByText("Sign out").click()
  await expect(page).toHaveURL("http://localhost:3000/")
  expect((await page.request.get(attachment!)).status()).toBe(401)
  await agent.close()
  await other.close()
})
test("Admin invitation email and password setup", async ({ page, browser }) => {
  let message = ""
  const smtp = createServer((req, res) => {
    let body = ""
    req.on("data", (chunk) => {
      body += chunk.toString()
    })
    req.on("end", () => {
      if (req.url !== "/emails" || req.headers.authorization !== "Bearer local-test-only") {
        res.writeHead(401).end()
        return
      }
      const data = JSON.parse(body)
      message = data.text
      res
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ id: "test-email" }))
    })
  })
  await new Promise<void>((resolve, reject) => {
    smtp.on("error", reject)
    smtp.listen(1026, "127.0.0.1", resolve)
  })
  try {
    await login(page, "admin")
    await page.goto("/users")
    await page.getByText("Invite user", { exact: true }).first().click()
    await page.locator("dialog [name=name]").fill("Invited tester")
    await page.locator("dialog [name=email]").fill("invite" + run + "@example.test")
    await page.getByText("Send invitation").click()
    await expect(page.locator("dialog[open]")).toHaveCount(0)
    const link = message
      .replace(/=\r?\n/g, "")
      .replace(/=3D/g, "=")
      .match(/http:\/\/localhost:3000\/api\/auth\/reset-password\/[^\s]+/)?.[0]
    expect(link).toBeTruthy()
    const invited = await browser.newPage()
    await invited.goto(link!)
    await invited.locator("input[name=password]").fill(password)
    await invited.getByText("Save password").click()
    await expect(invited.getByText(/Your password is set/)).toBeVisible()
    await login(invited, "invite")
    await expect(invited.getByRole("heading", { name: "My tickets" })).toBeVisible()
    const row = page.getByRole("row").filter({ hasText: "invite" + run + "@example.test" })
    await row.getByText("Edit").click()
    await page.locator("dialog[open] [name=state]").selectOption("disabled")
    await page.locator("dialog[open]").getByText("Save changes").click()
    await expect(row.locator(".badge").filter({ hasText: "Disabled" })).toBeVisible()
    await invited.reload()
    await expect(invited).toHaveURL(/sign-in/)
    await invited.close()
  } finally {
    smtp.close()
  }
})

test("Managed services public enquiry and company workspace", async ({ page, browser }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: /Technology that works/ })).toBeVisible()
  await page.getByRole("button", { name: "Choose Business" }).click()
  const quote = page.locator("#quote")
  await quote.locator("[name=company]").fill("Prospect " + run)
  await quote.locator("[name=contact]").fill("Prospect Contact")
  await quote.locator("[name=email]").fill("prospect" + run + "@example.test")
  await quote.getByRole("button", { name: "Send enquiry" }).click()
  await expect(quote.getByRole("status")).toContainText("has been received")
  await login(page, "admin")
  await page.goto("/workspace?tab=Enquiries")
  await expect(page.getByText("Prospect " + run, { exact: false }).first()).toBeVisible()
  await page.goto("/workspace")
  await page.getByText("Add company", { exact: true }).click()
  const add = page.locator("aside details form")
  await add.locator("[name=name]").fill("Company " + run)
  await add.locator("[name=email]").fill("company" + run + "@example.test")
  await add.getByRole("button", { name: "Create", exact: true }).click()
  await expect(page.getByRole("link", { name: new RegExp("Company " + run) })).toBeVisible()
  await page.getByRole("link", { name: new RegExp("Company " + run) }).click()
  await page.getByRole("link", { name: "Contract", exact: true }).click()
  const contract = page.locator("form.msp-form").last()
  await contract.locator("[name=plan]").selectOption("Business")
  await contract
    .locator("[name=start]")
    .fill(new Date(Date.now() - 86400000).toISOString().slice(0, 10))
  await contract.locator("[name=active]").selectOption("yes")
  await contract.locator("[name=plan]").selectOption("Business")
  await expect(contract.locator("[name=plan]")).toHaveValue("Business")
  await contract.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText("ACTIVE AGREEMENT", { exact: true })).toBeVisible()
  await expect(
    page.getByText("Business · company" + run + "@example.test", { exact: true }),
  ).toBeVisible()
  await page.getByRole("link", { name: "Assets", exact: true }).click()
  await page.getByText("Add device", { exact: true }).click()
  const device = page.locator("details form").last()
  await device.locator("[name=name]").fill("Office laptop")
  await device.getByRole("button", { name: "Save" }).click()
  await expect(page.getByRole("heading", { name: "Office laptop · End-user" })).toBeVisible()
  await page.getByRole("link", { name: "Members", exact: true }).click()
  const member = page.locator("form.msp-form").last()
  await member
    .locator("[name=userId]")
    .selectOption({ label: "Test client " + run + " (client" + run + "@example.test)" })
  await member.locator("[name=role]").selectOption("client_admin")
  await member.getByRole("button", { name: "Link member" }).click()
  await expect(
    page.getByText("Test client " + run + " · client" + run + "@example.test"),
  ).toBeVisible()
  const c = await browser.newPage()
  await login(c, "client")
  await c.goto("/workspace")
  await expect(c.getByRole("heading", { name: "Company " + run, exact: true })).toBeVisible()
  await c.goto("/tickets/new")
  await c.locator("[name=subject]").fill("Contracted outage " + run)
  await c.locator("[name=category]").selectOption("Network")
  await c.locator("[name=priority]").selectOption("CRITICAL")
  await c.locator("[name=body]").fill("Office internet is down.")
  await c.getByRole("button", { name: "Submit ticket" }).click()
  await expect(c.getByText("Response SLA: Awaiting response")).toBeVisible()
  const ticket = c.url()
  const outsider = await browser.newPage()
  await login(outsider, "other")
  await outsider.goto(ticket)
  await expect(outsider.getByText("Page unavailable")).toBeVisible()
  await page.goto(ticket)
  await page.getByRole("button", { name: "Start response" }).click()
  await expect(page.getByText("Response SLA: Met")).toBeVisible()
  // Verify finance workflow on the exact company, including the covered laptop.
  const companyUrl = await page.request.get("/api/health")
  expect(companyUrl.status()).toBe(200)
  await page.goto("/workspace")
  await page.getByRole("link", { name: new RegExp("Company " + run) }).click()
  await page.getByRole("link", { name: "Invoices", exact: true }).click()
  await page.getByRole("button", { name: "Issue monthly invoice" }).click()
  await expect(page.getByRole("heading", { name: /Invoice #/ })).toBeVisible()
  await expect(page.getByText("BZD 945.00", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Record payment" }).click()
  await expect(page.getByText("Paid", { exact: true })).toBeVisible()
  await c.close()
  await outsider.close()
})
