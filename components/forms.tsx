"use client"
import { useState, useRef } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { ArrowRight, LockKeyhole, Send, CheckCircle, Plus, X } from "lucide-react"
import { perform } from "@/lib/actions"
import { AttachmentUpload, type DraftAttachment } from "./attachments"
import { MAX_ATTACHMENTS, MAX_ATTACHMENT_BYTES } from "@/lib/files"
import { categories, priorities, statuses, rolesList, labels, ticketForm } from "@/lib/schema"
type Agent = { id: string; name: string }
type State = {
  id: number
  priority: string
  status: string
  assigneeId: string | null
  version: number
}
function Options({ items }: { items: readonly (keyof typeof labels)[] }) {
  return items.map((v) => (
    <option key={v} value={v}>
      {labels[v]}
    </option>
  ))
}
function Form({
  action,
  children,
  done,
  className = "stack",
  drafts = [],
}: {
  action: string
  children: React.ReactNode
  done?: () => void
  className?: string
  drafts?: DraftAttachment[]
}) {
  const [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("")
  const router = useRouter(),
    busy = useRef(false)
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy.current) return
    const el = e.currentTarget,
      data = new FormData(el)
    data.set("action", action)
    // Build the payload from the current draft list, including removals and labels.
    data.delete("files")
    data.delete("fileLabels")
    for (const draft of drafts) {
      data.append("files", draft.file)
      data.append("fileLabels", draft.label)
    }
    setError("")
    setSuccess("")
    if (action === "create") {
      const parsed = ticketForm.safeParse(Object.fromEntries(data))
      if (!parsed.success) {
        setError(parsed.error.issues[0].message)
        return
      }
    }
    const files = data.getAll("files").filter((v): v is File => v instanceof File)
    if (
      files.length > MAX_ATTACHMENTS ||
      files.reduce((n, f) => n + f.size, 0) > MAX_ATTACHMENT_BYTES
    ) {
      setError("Choose up to three files totalling 4 MB or less.")
      return
    }
    busy.current = true
    setPending(true)
    try {
      const r = await perform(data)
      if (r.error) {
        setError(r.error)
        return
      }
      if (r.url) {
        router.push(r.url)
        return
      }
      if (action === "reply" || action === "invite") el.reset()
      setSuccess(r.success || "")
      done?.()
      router.refresh()
    } catch {
      setError("Request failed. Check your connection and try again.")
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset className={className} disabled={pending}>
        {children}
      </fieldset>
      {pending ? (
        <p role="status">Saving…</p>
      ) : error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : success ? (
        <p className="success" role="status">
          {success}
        </p>
      ) : null}
    </form>
  )
}
export function NewTicket({
  companies = [],
  assets = [],
}: {
  companies?: { id: number; name: string }[]
  assets?: { id: number; name: string }[]
}) {
  const [drafts, setDrafts] = useState<DraftAttachment[]>([])
  return (
    <Form action="create" drafts={drafts}>
      {companies.length > 0 && (
        <label>
          Company
          <select name="organizationId">
            <option value="0">No client company</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {assets.length > 0 && (
        <label>
          Covered device
          <select name="assetId">
            <option value="0">Not associated</option>
            {assets.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Subject
        <input
          name="subject"
          placeholder="Briefly describe the issue"
          required
          minLength={3}
          maxLength={160}
        />
      </label>
      <div className="pair">
        <label>
          Category
          <select name="category" required defaultValue="">
            <option value="" disabled>
              Select category
            </option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Priority
          <select name="priority" defaultValue="MEDIUM">
            <Options items={priorities} />
          </select>
        </label>
      </div>
      <label>
        Description
        <textarea
          name="body"
          rows={5}
          placeholder="What happened, and what did you expect?"
          maxLength={8000}
          required
        />
      </label>
      <div>
        <strong>
          Attachments <small>(optional)</small>
        </strong>
        <AttachmentUpload files={drafts} setFiles={setDrafts} />
        <small>PNG, JPG, PDF, TXT or LOG · Up to 3 files, 4 MB total</small>
      </div>
      <div className="row end">
        <Link className="btn light" href="/tickets">
          Cancel
        </Link>
        <button className="btn">
          Submit ticket <ArrowRight size={19} />
        </button>
      </div>
    </Form>
  )
}
export function Reply({ id, staff, resolved }: { id: number; staff: boolean; resolved: boolean }) {
  const [note, setNote] = useState(false),
    [key, reset] = useState(0)
  const [drafts, setDrafts] = useState<DraftAttachment[]>([])
  function changeMode(next: boolean) {
    if (next !== note) {
      setDrafts([])
      setNote(next)
    }
  }
  return (
    <Form
      action="reply"
      drafts={drafts}
      className={note ? "composer private" : "composer"}
      done={() => {
        setDrafts([])
        reset(key + 1)
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={note ? "internal" : "public"} />
      {staff && (
        <div className="row tabs">
          <button type="button" aria-pressed={!note} onClick={() => changeMode(false)}>
            Reply to client
          </button>
          <button
            type="button"
            className="inline"
            aria-pressed={note}
            onClick={() => changeMode(true)}
          >
            <LockKeyhole size={16} />
            Internal note
          </button>
        </div>
      )}
      <textarea
        key={String(note)}
        name="body"
        aria-label={note ? "Internal note" : "Reply"}
        required
        maxLength={8000}
        rows={4}
        placeholder={note ? "Only your support team can see this note." : "Write a reply…"}
      />
      <div className="between">
        <AttachmentUpload key={key + String(note)} files={drafts} setFiles={setDrafts} small />
        <button className="btn">
          <Send size={17} />
          {note ? "Add note" : resolved ? "Reopen & reply" : "Send reply"}
        </button>
      </div>
    </Form>
  )
}
export function Manage({
  ticket,
  staff,
  agents,
}: {
  ticket: State
  staff: boolean
  agents: Agent[]
}) {
  if (!staff && ticket.status === "RESOLVED") return <small>Reply to reopen this ticket.</small>
  return (
    <Form action={staff ? "edit" : "resolve"}>
      <input type="hidden" name="id" value={ticket.id} />
      <input type="hidden" name="version" value={ticket.version} />
      {staff ? (
        <>
          <label>
            Status
            <select name="status" defaultValue={ticket.status}>
              <Options items={statuses} />
            </select>
          </label>
          <label>
            Priority
            <select name="priority" defaultValue={ticket.priority}>
              <Options items={priorities} />
            </select>
          </label>
          <label>
            Assigned to
            <select name="assigneeId" defaultValue={ticket.assigneeId ?? ""}>
              <option value="">Unassigned</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn">Save changes</button>
        </>
      ) : (
        <button className="btn light">
          <CheckCircle size={18} />
          Mark as resolved
        </button>
      )}
    </Form>
  )
}
type Account = { id: string; name: string; role: string; banned: boolean; emailVerified: boolean }
export function UserDialog({ account }: { account?: Account }) {
  const ref = useRef<HTMLDialogElement>(null),
    [key, reset] = useState(0)
  return (
    <>
      <button
        className={account ? "btn light small" : "btn"}
        onClick={() => {
          reset((k) => k + 1)
          ref.current?.showModal()
        }}
      >
        {account ? (
          "Edit"
        ) : (
          <>
            <Plus size={19} />
            Invite user
          </>
        )}
      </button>
      <dialog ref={ref} aria-label={account ? "Edit user" : "Invite user"}>
        <div className="between">
          <h2>{account ? account.name : "Invite user"}</h2>
          <button aria-label="Close" onClick={() => ref.current?.close()}>
            <X />
          </button>
        </div>
        <Form key={key} action={account ? "account" : "invite"} done={() => ref.current?.close()}>
          {account ? (
            <>
              <input type="hidden" name="id" value={account.id} />
              <label>
                Access
                <select name="state" defaultValue={account.banned ? "disabled" : "enabled"}>
                  <option value="enabled">Enabled</option>
                  <option value="disabled">Disabled</option>
                  {!account.emailVerified && !account.banned && (
                    <option value="resend">Resend invitation only</option>
                  )}
                </select>
              </label>
            </>
          ) : (
            <>
              <label>
                Name
                <input name="name" required minLength={2} maxLength={80} />
              </label>
              <label>
                Email address
                <input name="email" type="email" required maxLength={191} />
              </label>
            </>
          )}
          <label>
            Role
            <select name="role" defaultValue={account?.role || "client"}>
              <Options items={rolesList} />
            </select>
          </label>
          <button className="btn">{account ? "Save changes" : "Send invitation"}</button>
        </Form>
      </dialog>
    </>
  )
}
