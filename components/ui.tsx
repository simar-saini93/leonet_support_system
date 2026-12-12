import { Flag, ChevronLeft, ChevronRight } from "lucide-react"
import Link from "next/link"
import { labels, statuses, priorities } from "@/lib/schema"
import { pageLink, type Query } from "@/lib/queries"
export function Badge({ value }: { value: (typeof statuses)[number] }) {
  return <span className={"badge " + value}>{labels[value]}</span>
}
export function Priority({ value }: { value: (typeof priorities)[number] }) {
  return (
    <span className="inline">
      <Flag size={15} fill="currentColor" className={value} />
      {labels[value]}
    </span>
  )
}
export function Avatar({ name }: { name: string }) {
  return (
    <span className="avatar">
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0])
        .join("")
        .toUpperCase()}
    </span>
  )
}
export function Pagination({
  count,
  page,
  params,
  path,
  size,
}: {
  count: number
  page: number
  params: Query
  path: string
  size: number
}) {
  const last = Math.max(1, Math.ceil(count / size))
  const start = Math.max(1, Math.min(page - 1, last - 2))
  return (
    <div className="between pagination">
      <small>
        {count ? (page - 1) * size + 1 : 0}–{Math.min(count, page * size)} of {count}
      </small>
      <nav>
        {page > 1 && (
          <Link aria-label="Previous page" href={pageLink(path, params, page - 1)}>
            <ChevronLeft />
          </Link>
        )}
        {Array.from({ length: Math.min(3, last) }, (_, i) => start + i).map((n) => (
          <Link
            key={n}
            aria-current={n === page ? "page" : undefined}
            href={pageLink(path, params, n)}
          >
            {n}
          </Link>
        ))}
        {page < last && (
          <Link aria-label="Next page" href={pageLink(path, params, page + 1)}>
            <ChevronRight />
          </Link>
        )}
      </nav>
    </div>
  )
}
