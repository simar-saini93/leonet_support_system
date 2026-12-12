import Link from "next/link"
export default function Missing() {
  return (
    <main className="wrap narrow stack">
      <h1>Page unavailable</h1>
      <p>This page doesn’t exist or you don’t have access.</p>
      <Link href="/tickets" className="link">
        Back to tickets
      </Link>
    </main>
  )
}
