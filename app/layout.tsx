import "@fontsource-variable/plus-jakarta-sans"
import "./globals.css"
import type { Metadata } from "next"
export const metadata: Metadata = {
  title: "Leonet | Support Portal",
  description: "Create, track and resolve IT support requests.",
  robots: { index: false, follow: false },
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
