"use client"
import { useState } from "react"
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react"
export default function Login({
  token,
  next,
  invalid,
}: {
  token?: string
  next: string
  invalid: boolean
}) {
  const [mode, setMode] = useState(token ? "reset" : invalid ? "forgot" : "login")
  const [busy, setBusy] = useState(false),
    [visible, show] = useState(false),
    [msg, setMsg] = useState(invalid ? "This link expired. Request a fresh one." : "")
  const login = mode === "login",
    forgot = mode === "forgot"
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget,
      data = new FormData(form)
    const password = data.get("password"),
      email = data.get("email")
    setBusy(true)
    setMsg("")
    try {
      const result = await fetch(
        "/api/auth/" +
          (login ? "sign-in/email" : forgot ? "request-password-reset" : "reset-password"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            login
              ? { email, password, rememberMe: data.has("remember") }
              : forgot
                ? { email, redirectTo: location.origin + "/sign-in" }
                : { token, newPassword: password },
          ),
        },
      )
      if (!result.ok) {
        setMsg(
          result.status === 429
            ? "Too many attempts. Try again in a minute."
            : login
              ? "Unable to sign in. Check your email and password."
              : forgot
                ? "Unable to send an email. Contact support."
                : "This link may have expired. Request a new one.",
        )
        return
      }
      if (login) {
        location.assign(next)
        return
      }
      if (forgot) {
        setMsg("If your account exists, check your email for a password link.")
        return
      }
      form.reset()
      history.replaceState(null, "", "/sign-in")
      show(false)
      setMode("login")
      setMsg("Your password is set. Sign in to continue.")
    } catch {
      setMsg("Unable to connect. Please try again.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <h1>
        {login ? (
          <>
            Welcome <em>back</em>
          </>
        ) : forgot ? (
          "Reset password"
        ) : (
          "Set password"
        )}
      </h1>
      <p className="intro">
        {login
          ? "Sign in to manage your Leonet services and support tickets."
          : forgot
            ? "Enter your email to receive a reset link."
            : "Choose a password of 12 to 128 characters."}
      </p>
      <form className="stack" onSubmit={submit}>
        {mode !== "reset" && (
          <label>
            Email address
            <span className="inputIcon">
              <Mail />
              <input
                required
                type="email"
                name="email"
                placeholder="name@company.com"
                autoComplete="email"
              />
            </span>
          </label>
        )}
        {!forgot && (
          <label>
            {login ? "Password" : "New password"}
            <span className="inputIcon">
              <LockKeyhole />
              <input
                type={visible ? "text" : "password"}
                name="password"
                aria-label={login ? "Password" : "New password"}
                required
                minLength={login ? 1 : 12}
                maxLength={128}
                autoComplete={login ? "current-password" : "new-password"}
                placeholder="••••••••••"
              />
              <button
                type="button"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </span>
          </label>
        )}
        {login && (
          <div className="between">
            <label className="inline">
              <input type="checkbox" name="remember" /> Remember me
            </label>
            <button
              type="button"
              className="link"
              onClick={() => {
                setMode("forgot")
                setMsg("")
              }}
            >
              Forgot password?
            </button>
          </div>
        )}
        {msg && (
          <p className="notice" role="status">
            {msg}
          </p>
        )}
        <button className="btn" disabled={busy}>
          {busy ? "Please wait…" : login ? "Sign in" : forgot ? "Send reset link" : "Save password"}
          <ArrowRight size={20} />
        </button>
        {login ? (
          <small>Need access? Contact your administrator.</small>
        ) : (
          <a href="/sign-in" className="link">
            Back to sign in
          </a>
        )}
      </form>
    </section>
  )
}
