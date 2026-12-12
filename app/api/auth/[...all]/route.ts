import { auth } from "@/lib/auth"
// Admin endpoints are server-only. Expose only the flows this portal uses.
async function handle(req: Request) {
  const url = new URL(req.url)
  const path = url.pathname.slice("/api/auth/".length)
  const allowed =
    req.method === "GET"
      ? /^reset-password\/[a-zA-Z0-9_-]+$/.test(path)
      : ["sign-in/email", "sign-out", "request-password-reset", "reset-password"].includes(path)
  if (!allowed) return new Response(null, { status: 404 })
  return auth.handler(req)
}
export { handle as GET, handle as POST }
