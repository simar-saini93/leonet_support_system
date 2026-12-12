"use client"
import Link from "next/link"
import { Bell, ChevronDown, LogOut } from "lucide-react"
import { useRef, useEffect, useState } from "react"
import { create } from "zustand"
import { perform } from "@/lib/actions"
import { useRouter } from "next/navigation"
type Panel = "notifications" | "account" | null
const useMenu = create<{ open: Panel; toggle: (v: Panel) => void }>((set) => ({
  open: null,
  toggle: (v) => set((s) => ({ open: s.open === v ? null : v })),
}))
export function Menu({
  user,
  notices,
}: {
  user: { name: string; email: string; role: string }
  notices: { id: number; ticketId: number; label: string; ticket: { subject: string } }[]
}) {
  const { open, toggle } = useMenu(),
    ref = useRef<HTMLDivElement>(null),
    router = useRouter()
  const [error, setError] = useState("")
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) toggle(null)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") toggle(null)
    }
    document.addEventListener("pointerdown", close)
    document.addEventListener("keydown", key)
    return () => {
      document.removeEventListener("pointerdown", close)
      document.removeEventListener("keydown", key)
      toggle(null)
    }
  }, [toggle])
  async function logout() {
    try {
      const r = await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
      if (r.ok) {
        location.assign("/")
        return
      }
    } catch {}
    setError("Sign out failed. Try again.")
  }
  return (
    <div ref={ref} className="menu inline">
      <button
        aria-label="Notifications"
        onClick={() => toggle("notifications")}
        aria-expanded={open === "notifications"}
      >
        <Bell />
        {notices.length > 0 && <b />}
      </button>
      <button
        className="inline"
        aria-label="Account"
        onClick={() => toggle("account")}
        aria-expanded={open === "account"}
      >
        <span className="avatar">
          {user.name
            .split(/\s+/)
            .slice(0, 2)
            .map((n) => n[0])
            .join("")
            .toUpperCase()}
        </span>
        <ChevronDown size={18} />
      </button>
      {open && (
        <div className="panel dropdown stack">
          {open === "account" ? (
            <>
              <strong>{user.name}</strong>
              <small>
                {user.email} · {user.role}
              </small>
              <button className="inline link" onClick={logout}>
                <LogOut size={17} /> Sign out
              </button>
            </>
          ) : (
            <>
              <strong>Notifications</strong>
              {notices.map((n) => (
                <Link href={"/tickets/" + n.ticketId} key={n.id} onClick={() => toggle(null)}>
                  <small>
                    {n.label} · #{n.ticketId}
                  </small>
                  <br />
                  {n.ticket.subject}
                </Link>
              ))}
              {notices.length ? (
                <button
                  className="link"
                  onClick={async () => {
                    const f = new FormData()
                    f.set("action", "seen")
                    const r = await perform(f)
                    if (r.error) setError(r.error)
                    else router.refresh()
                  }}
                >
                  Mark all as read
                </button>
              ) : (
                <small>You’re all caught up.</small>
              )}
            </>
          )}
          {error && <small role="alert">{error}</small>}
        </div>
      )}
    </div>
  )
}
