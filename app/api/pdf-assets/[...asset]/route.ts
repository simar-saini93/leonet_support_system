import { readFile } from "node:fs/promises"
import { join } from "node:path"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Only serve known, packaged PDF.js resources. No user files or arbitrary paths.
const folders: Record<string, RegExp> = {
  cmaps: /^[a-zA-Z0-9_.-]+\.bcmap$/,
  standard_fonts: /^[a-zA-Z0-9_.-]+\.(pfb|ttf|otf)$/,
  iccs: /^[a-zA-Z0-9_.-]+\.icc$/,
  wasm: /^[a-zA-Z0-9_.-]+\.(wasm|js)$/,
}

export async function GET(_: Request, { params }: { params: Promise<{ asset: string[] }> }) {
  const asset = (await params).asset
  const [folder, filename] = asset
  if (
    asset.length !== 2 ||
    ((folder !== "build" || filename !== "pdf.worker.min.mjs") &&
      !(Object.hasOwn(folders, folder) && folders[folder].test(filename)))
  )
    return new Response(null, { status: 404 })
  try {
    const bytes = await readFile(
      join(process.cwd(), "node_modules", "pdfjs-dist", folder, filename),
    )
    const type = /\.m?js$/.test(filename)
      ? "text/javascript"
      : filename.endsWith(".wasm")
        ? "application/wasm"
        : "application/octet-stream"
    return new Response(bytes, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch {
    return new Response(null, { status: 404 })
  }
}
