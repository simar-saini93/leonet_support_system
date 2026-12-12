import Link from "next/link"
export function Brand() {
  return (
    <Link href="/" className="brand">
      <img src="/icon.svg" width="46" height="46" alt="" />
      Leonet<span>Support Portal</span>
    </Link>
  )
}
export function Footer() {
  return (
    <footer className="wrap">
      <span>© {new Date().getFullYear()} Leonet</span>
      <Link href="/privacy">Privacy policy</Link>
    </footer>
  )
}
export function Artwork({ lock = false }: { lock?: boolean }) {
  return (
    <div className="art" aria-hidden="true">
      <svg viewBox="0 0 640 480">
        <path
          d="M42 260C-40 120 70 35 198 114S755 300 595 376Q520 405 450 372"
          stroke="#2775fd"
          fill="none"
          strokeWidth="1.5"
          strokeDasharray="8 8"
        />
      </svg>
      <img src={lock ? "/lock.png" : "/ticket.png"} alt="" />
    </div>
  )
}
