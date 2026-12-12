import { Brand, Footer } from "@/components/brand"
export default function Privacy() {
  return (
    <div className="public">
      <header className="wrap publicHead">
        <Brand />
      </header>
      <main className="wrap narrow stack">
        <h1>Privacy policy</h1>
        <p>
          This portal stores your name, work email, session information, support messages,
          attachments, ticket history, company, asset and billing records to provide IT support.
          Essential cookies keep you signed in. Account invitations, password resets and ticket
          notices go to your work email through Resend.
        </p>
        <h2>Who can see requests?</h2>
        <p>
          Employees can read their own tickets. Company admins and approvers can read company
          tickets. Support agents and administrators can read and manage requests across the portal.
          Internal notes are restricted to staff. Administrative changes are logged.
        </p>
        <h2>What to share</h2>
        <p>
          Remove passwords, payment details and guest information from messages and screenshots.
          Send only what the support team needs.
        </p>
        <h2>Access and retention</h2>
        <p>
          Records remain in the system until removed by its operator. Contact your organization’s
          administrator for retention details or to request access, corrections or removal.
        </p>
      </main>
      <Footer />
    </div>
  )
}
