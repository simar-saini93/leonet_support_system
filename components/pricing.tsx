"use client"
import { useState } from "react"
import { plans, planNames, monthly, onboarding, money, type Plan } from "@/lib/plans"
import { MspForm } from "./msp-form"
export function Pricing() {
  const [users, U] = useState(10),
    [net, N] = useState(0),
    [server, S] = useState(0),
    [term, T] = useState(12),
    [choice, C] = useState<Plan>("Business"),
    [tax, setTax] = useState(false)
  return (
    <div className="msp-pricing">
      <div className="panel msp-calculator">
        {[
          ["End-user devices", users, U],
          ["Network nodes", net, N],
          ["Servers", server, S],
        ].map(([label, n, set]) => (
          <label key={String(label)}>
            {String(label)}
            <input
              type="number"
              min="0"
              max="10000"
              value={Number(n)}
              onChange={(e) =>
                (set as (n: number) => void)(
                  Math.max(0, Math.min(10000, Math.floor(Number(e.target.value) || 0))),
                )
              }
            />
          </label>
        ))}
        <label>
          Contract term
          <select value={term} onChange={(e) => T(Number(e.target.value))}>
            <option value="12">12 months</option>
            <option value="1">Month to month</option>
            <option value="6">6 months</option>
          </select>
        </label>
      </div>
      <div className="row msp-tax">
        <label>
          <input type="checkbox" checked={tax} onChange={(e) => setTax(e.target.checked)} /> Include
          illustrative 12.5% GST
        </label>
      </div>
      <div className="msp-plan-grid">
        {planNames.map((p) => {
          const rate = plans[p]
          return (
            <article className={"panel msp-plan " + (p === choice ? "chosen" : "")} key={p}>
              <small>
                {p === "Business"
                  ? "RECOMMENDED"
                  : p === "Premium"
                    ? "UPTIME-FOCUSED"
                    : "ESSENTIAL COVERAGE"}
              </small>
              <h3>{p}</h3>
              <h2>
                {money(Math.round(monthly(p, users, net, server) * (tax ? 1.125 : 1)))}
                <small> / month</small>
              </h2>
              <p>{tax ? "Including illustrative GST" : "Excluding proposed GST"}</p>
              <ul>
                <li>Base: {money(rate.base * 100)}</li>
                <li>End-user: {money(rate.endUser * 100)}/device</li>
                <li>Network: {money(rate.network * 100)}/node</li>
                <li>Server: {money(rate.server * 100)}/server</li>
                <li>
                  Critical: {rate.critical} min · High: {rate.high} min
                </li>
                <li>
                  {rate.onsite} included onsite hours{p === "Premium" ? " + quarterly visit" : ""}
                </li>
                <li>{rate.discount}% off professional services</li>
                <li>Additional onsite: BZD {rate.overtime}/hour</li>
                <li>Onboarding: {money(onboarding(p, term))}</li>
              </ul>
              <button
                type="button"
                className={"btn " + (p === choice ? "" : "light")}
                onClick={() => {
                  C(p)
                  document.getElementById("quote")?.scrollIntoView({ behavior: "smooth" })
                }}
              >
                Choose {p}
              </button>
            </article>
          )
        })}
      </div>
      <section className="panel stack">
        <h2>Compare plan coverage</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Service</th>
                {planNames.map((p) => (
                  <th key={p}>{p}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                [
                  "24/7 NOC, remote support and unlimited calls on covered nodes",
                  "Included",
                  "Included",
                  "Included",
                ],
                [
                  "PC monitoring, patching, managed antivirus",
                  "Included",
                  "Included",
                  "EDR replaces antivirus",
                ],
                ["Cloud and daily server backup (1 TB)", "—", "Included", "Included"],
                ["Network monitoring, firmware and MFA", "—", "Included", "Included"],
                ["Vendor liaison and quarterly health reports", "—", "Included", "Included"],
                ["Quarterly restore test, disaster recovery plan", "—", "—", "Included"],
                ["Named technician, staff training, IT budget", "—", "—", "Included"],
                ["New PC and user onboarding labour", "Quoted", "Quoted", "Up to 2/month"],
                ["Critical response", "2 hours", "1 hour", "30 minutes"],
                ["High response", "4 hours", "2 hours", "1 hour"],
                ["Normal response", "Next business day", "4 business hours", "2 business hours"],
                ["Low response", "2 business days", "Next business day", "1 business day"],
                [
                  "Onsite arrival (service area)",
                  "Next business day",
                  "Same day if logged by noon",
                  "Within 4 business hours",
                ],
              ].map(([label, ...values]) => (
                <tr key={label}>
                  <td>{label}</td>
                  {values.map((v, i) => (
                    <td key={i}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>
          Critical and High response targets run 24/7. Normal and Low use Belize business hours:
          Mon–Fri 8am–5pm, Sat 8am–12pm. Response is when a technician begins working, not a
          resolution guarantee.
        </small>
      </section>
      <section id="quote" className="panel msp-quote">
        <h2>Request a quotation</h2>
        <p>
          {choice} · {money(monthly(choice, users, net, server))}/month before GST. Final pricing is
          subject to confirmation.
        </p>
        <MspForm quote action="request" button="Send enquiry">
          <input type="hidden" name="plan" value={choice} />
          <input type="hidden" name="endUsers" value={users} />
          <input type="hidden" name="network" value={net} />
          <input type="hidden" name="servers" value={server} />
          <input type="hidden" name="months" value={term} />
          <label>
            Company
            <input required name="company" maxLength={150} />
          </label>
          <label>
            Contact name
            <input required name="contact" maxLength={150} />
          </label>
          <label>
            Email
            <input required name="email" type="email" />
          </label>
          <label>
            Requirements
            <textarea name="notes" maxLength={4000} />
          </label>
          <label hidden>
            Website
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </MspForm>
      </section>
    </div>
  )
}
