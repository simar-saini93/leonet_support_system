import { redirect } from "next/navigation"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { Brand, Artwork, Footer } from "@/components/brand"
import { viewer } from "@/lib/session"
import { safeNext } from "@/lib/schema"
import Login from "./login"
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string; next?: string }>
}) {
  const { token, error, next } = await searchParams
  if (!token && !error && (await viewer())) redirect(safeNext(next))
  return (
    <div className="public">
      <header className="wrap publicHead">
        <Brand />
        <Link href="/" className="inline">
          <ArrowLeft size={18} /> Back to home
        </Link>
      </header>
      <main className="wrap login">
        <Login token={token} next={safeNext(next)} invalid={!!error} />
        <Artwork lock />
      </main>
      <Footer />
    </div>
  )
}
