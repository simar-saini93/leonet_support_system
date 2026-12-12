import Link from "next/link"
import { Artwork, Brand, Footer } from "@/components/brand"
import { viewer } from "@/lib/session"
import {
  Headset,
  ShieldCheck,
  Cloud,
  Network,
  ArrowRight,
  CheckCircle2,
  MapPin,
} from "lucide-react"
import { Pricing } from "@/components/pricing"
import { rateCard, zones, money } from "@/lib/plans"
export default async function Landing() {
  const user = await viewer()
  return (
    <div className="public msp-site">
      <header className="wrap publicHead">
        <Brand />
        <nav className="msp-public-nav">
          <a href="#services">Services</a>
          <a href="#plans">Plans</a>
          <a href="#coverage">Coverage</a>
        </nav>
        <Link className="btn light" href={user ? "/workspace" : "/sign-in?next=%2Fworkspace"}>
          {user ? "Workspace" : "Client login"} <ArrowRight size={17} />
        </Link>
      </header>
      <main>
        <section className="wrap msp-hero">
          <div>
            <div className="msp-kicker">
              <Headset size={18} /> 24/7/365 IT SUPPORT IN BELIZE
            </div>
            <h1>
              Technology that works. <em>Support that’s always there.</em>
            </h1>
            <p>
              Keep your business running with remote support, proactive monitoring, cybersecurity
              and onsite expertise. One trusted team, one transparent monthly plan.
            </p>
            <div className="row">
              <a className="btn" href="#plans">
                Explore support plans <ArrowRight size={18} />
              </a>
              <Link className="btn light" href="/tickets/new">
                New ticket
              </Link>
            </div>
            <p className="msp-micro">Belize-based support · BZD pricing · Flexible coverage</p>
          </div>
          <Artwork />
        </section>
        <section id="services" className="msp-band">
          <div className="wrap">
            <p className="msp-kicker">BUILT FOR BUSINESS</p>
            <h2>IT support, without the complexity.</h2>
            <div className="msp-service-grid">
              {[
                [
                  Headset,
                  "Always-on NOC",
                  "Phone, email and remote desktop support around the clock.",
                ],
                [
                  ShieldCheck,
                  "Security & protection",
                  "Managed antivirus, patching and advanced security by plan.",
                ],
                [Cloud, "Backup & recovery", "Cloud and server backups on Business and Premium."],
                [
                  Network,
                  "Onsite & infrastructure",
                  "Network support and technician dispatch when remote support is not enough.",
                ],
              ].map(([Icon, title, desc]) => {
                const I = Icon as typeof Headset
                return (
                  <article className="panel" key={String(title)}>
                    <I size={28} />
                    <h3>{String(title)}</h3>
                    <p>{String(desc)}</p>
                  </article>
                )
              })}
            </div>
          </div>
        </section>
        <section className="wrap msp-section" id="plans">
          <p className="msp-kicker">TRANSPARENT PRICING</p>
          <h2>Choose the support your business needs.</h2>
          <p>
            Every plan includes 24/7 remote support. The base fee is separate from all devices,
            network nodes and servers.
          </p>
          <Pricing />
        </section>
        <section id="coverage" className="msp-band">
          <div className="wrap msp-two">
            <div>
              <p className="msp-kicker">ONSITE COVERAGE</p>
              <h2>Support across Belize.</h2>
              <p>
                Dispatch is arranged when remote support is not sufficient. Included hours cover
                onsite labour only; travel outside Belize City is charged per visit.
              </p>
              {Object.entries(zones).map(([zone, rate]) => (
                <div className="msp-line" key={zone}>
                  <span>
                    <MapPin size={16} /> {zone}
                  </span>
                  <span>{rate ? money(rate * 100) : "Free"}</span>
                </div>
              ))}
            </div>
            <div>
              <p className="msp-kicker">ADDITIONAL SERVICES</p>
              <h2>Professional services</h2>
              {rateCard.map(([label, rate]) => (
                <div className="msp-line" key={label}>
                  <span>{label}</span>
                  <span>{rate === "Quoted" ? rate : "BZD " + rate}</span>
                </div>
              ))}
              <p>
                Plan discounts apply to eligible services. Projects over 8 hours require a written
                quote.
              </p>
            </div>
          </div>
        </section>
        <section className="wrap msp-section">
          <h2>How it works</h2>
          <div className="msp-service-grid">
            {[
              "Request a quotation",
              "Confirm devices & agreement",
              "Onboard and monitor",
              "Get ongoing support",
            ].map((s, i) => (
              <article className="panel" key={s}>
                <CheckCircle2 />
                <h3>
                  {i + 1}. {s}
                </h3>
              </article>
            ))}
          </div>
          <h2>Frequently asked questions</h2>
          {[
            [
              "What counts as a node?",
              "Every desktop, laptop, thin client, phone or tablet counts as one end-user node. Routers, firewalls, switches and access points count as network nodes. Servers are separate.",
            ],
            [
              "Are onsite hours included?",
              "Business includes two hours per month and Premium includes six plus a scheduled quarterly visit. Unused hours do not roll over. After-hours onsite labour and travel are billed separately.",
            ],
            [
              "What is excluded?",
              "Hardware, licences, replacement parts, major projects, unsupported devices, disaster recovery work and after-hours onsite visits are outside plan coverage.",
            ],
            [
              "What is the contract term?",
              "Onboarding is waived on a 12-month agreement. Shorter terms have a one-time onboarding fee. Final scope and prices are confirmed in your agreement.",
            ],
          ].map(([q, a]) => (
            <details className="msp-faq" key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
          <a className="btn" href="#plans">
            Request a quote
          </a>
        </section>
      </main>
      <Footer />
    </div>
  )
}
