import Link from "next/link"
import { ArrowUpRight, type LucideIcon } from "lucide-react"

export const surface = "min-w-0 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm"

export const rupees = (value: number) => Number(value).toLocaleString("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 2,
})

const tones = ["bg-indigo-100 text-indigo-700", "bg-emerald-100 text-emerald-700", "bg-violet-100 text-violet-700", "bg-amber-100 text-amber-800"]

export function IconTile({ icon: Icon, tone = 0 }: { icon: LucideIcon; tone?: number }) {
  return <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tones[tone]}`}><Icon aria-hidden="true" className="size-4" /></span>
}

export function StatusBadge({ value }: { value: string }) {
  const color = ["active", "available", "approved", "paid", "completed", "joined", "accepted"].includes(value)
    ? "bg-emerald-100 text-emerald-800" : ["hold", "pending", "requested", "interview", "delivered"].includes(value)
    ? "bg-amber-100 text-amber-900" : ["rejected", "declined", "refunded", "disputed", "reversed"].includes(value)
    ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-slate-700"
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${color}`}>{value.replaceAll("_", " ")}</span>
}

export function QuickAction({ href, title, detail, icon, tone = 0 }: {
  href: string; title: string; detail: string; icon: LucideIcon; tone?: number
}) {
  return <Link href={href} className={`${surface} group grid gap-2.5 hover:border-indigo-300 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center`}>
    <IconTile icon={icon} tone={tone} />
    <span className="min-w-0"><span className="block text-sm font-bold leading-tight">{title}</span><span className="mt-1 block truncate text-xs text-slate-600" title={detail}>{detail}</span></span>
    <ArrowUpRight className="hidden size-4 text-slate-400 group-hover:text-indigo-600 sm:block" aria-hidden="true" />
  </Link>
}

export function SegmentedLinks({ label, items }: { label: string; items: { href: string; text: string; active: boolean }[] }) {
  return <nav aria-label={label} className="flex min-w-0 gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm [scrollbar-width:thin]">
    {items.map(item => <Link key={item.href} href={item.href} scroll={false} aria-current={item.active ? "page" : undefined}
      className={`inline-flex min-h-10 shrink-0 items-center rounded-lg px-3 text-sm font-semibold focus-visible:outline-indigo-600 ${item.active ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"}`}>
      {item.text}
    </Link>)}
  </nav>
}
