"use client"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { mspAction, requestQuote } from "@/lib/msp-actions"
import { perform } from "@/lib/actions"
export function MspForm({
  action,
  orgId = 1,
  children,
  button = "Save",
  quote = false,
}: {
  action: string
  orgId?: number
  children: React.ReactNode
  button?: string
  quote?: boolean
}) {
  const [pending, setPending] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false)
  const router = useRouter()
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  return (
    <form
      className="msp-form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (pending) return
        const form = e.currentTarget,
          data = new FormData(form)
        data.set("action", action)
        data.set("orgId", String(orgId))
        setPending(true)
        setMessage("")
        try {
          const r = quote
            ? await requestQuote(data)
            : action === "respond"
              ? await perform(data)
              : await mspAction(data)
          setError(!!r.error)
          setMessage(r.error || r.success || "Saved")
          if (!r.error) {
            if (quote) form.reset()
            router.refresh()
          }
        } catch {
          setError(true)
          setMessage("Request failed. Try again.")
        } finally {
          setPending(false)
        }
      }}
    >
      <fieldset className="msp-fields" disabled={pending || !ready}>
        {children}
        <button className="btn">{pending ? "Saving…" : button}</button>
      </fieldset>
      {message && (
        <p role={error ? "alert" : "status"} className={error ? "error" : "success"}>
          {message}
        </p>
      )}
    </form>
  )
}
export function StartResponse({ id }: { id: number }) {
  return (
    <MspForm action="respond" button="Start response">
      <input type="hidden" name="id" value={id} />
    </MspForm>
  )
}
