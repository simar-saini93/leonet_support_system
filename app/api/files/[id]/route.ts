import { viewer } from "@/lib/session"
import { db } from "@/lib/db"
import { scope, messageScope } from "@/lib/policy"
import { safeAttachmentMime } from "@/lib/files"
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await viewer()
  if (!user) return new Response(null, { status: 401 })
  const file = await db.attachment.findFirst({
    where: { id: (await params).id, message: { ...messageScope(user), ticket: scope(user) } },
  })
  if (!file) return new Response(null, { status: 404 })
  return new Response(file.data, {
    headers: {
      "Content-Type": safeAttachmentMime(file.mime),
      "Content-Disposition": 'attachment; filename="' + file.name + '"',
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "sandbox",
    },
  })
}
