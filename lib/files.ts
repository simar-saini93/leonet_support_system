import { z } from "zod"

export class InputError extends Error {}

export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024
export const MAX_ATTACHMENTS = 3
export const MAX_ATTACHMENT_LABEL = 100
export const ATTACHMENT_ACCEPT = ".png,.jpg,.jpeg,.pdf,.txt,.log"

const types = [
  { mime: "image/png", signature: [137, 80, 78, 71, 13, 10, 26, 10], ext: /\.png$/i },
  { mime: "image/jpeg", signature: [255, 216, 255], ext: /\.jpe?g$/i },
  { mime: "application/pdf", signature: [37, 80, 68, 70, 45], ext: /\.pdf$/i },
  { mime: "text/plain", signature: [], ext: /\.(txt|log)$/i },
] as const

export function attachmentMime(name: string) {
  return types.find((type) => type.ext.test(name))?.mime
}

export function safeAttachmentMime(mime: string): string {
  return types.some((t) => t.mime === mime) ? mime : "application/octet-stream"
}

const attachmentLabel = z.string().trim().max(MAX_ATTACHMENT_LABEL)

function isText(data: Uint8Array) {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(data)
    // Display plain text only. Reject binary controls except common whitespace.
    return !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)
  } catch {
    return false
  }
}

export async function attachments(form: FormData) {
  const files = form
    .getAll("files")
    .filter((item): item is File => typeof item !== "string" && item.size > 0)
  const values = form.getAll("fileLabels")
  if (
    files.length > MAX_ATTACHMENTS ||
    files.reduce((n, f) => n + f.size, 0) > MAX_ATTACHMENT_BYTES
  )
    throw new InputError("Attach up to 3 files totalling 4 MB.")
  if (values.length && values.length !== files.length)
    throw new InputError("Attachment labels do not match the selected files.")
  const labels = values.length ? values : files.map(() => "")
  return Promise.all(
    files.map(async (file, i) => {
      const data = new Uint8Array(await file.arrayBuffer())
      const format = types.find(
        (t) => t.ext.test(file.name) && t.signature.every((v, j) => data[j] === v),
      )
      if (!format || file.name.length > 150 || (format.mime === "text/plain" && !isText(data)))
        throw new InputError(
          "Use a valid PNG, JPG, PDF or UTF-8 text file with a filename under 150 characters.",
        )
      const label = attachmentLabel.safeParse(labels[i])
      if (!label.success) throw new InputError("Attachment labels must be 100 characters or fewer.")
      return {
        name: file.name.replace(/[^a-zA-Z0-9_. -]/g, "_"),
        mime: format.mime,
        label: label.data || null,
        data,
      }
    }),
  )
}
