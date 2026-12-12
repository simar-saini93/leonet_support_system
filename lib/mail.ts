export async function sendMail(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY,
    from = process.env.MAIL_FROM
  if (!key || !from) throw new Error("Configure RESEND_API_KEY and MAIL_FROM.")
  const test =
    process.env.ALLOW_TEST_DATA === "1" &&
    key === "local-test-only" &&
    process.env.BETTER_AUTH_URL === "http://localhost:3000"
  const res = await fetch(test ? "http://127.0.0.1:1026/emails" : "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text }),
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) throw new Error("Resend delivery request failed (" + res.status + ")")
}
