"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { LayoutDashboard, Wallet, ClipboardList, Users, Briefcase, Tags } from "lucide-react"

const core = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, paths: ["/admin"] },
  { href: "/admin/payouts", label: "Payouts & Holds", icon: Wallet, paths: ["/admin/payouts"] },
  { href: "/admin/deals", label: "Deals & Disputes", icon: ClipboardList, paths: ["/admin/deals"] },
  { href: "/admin/users", label: "Users & Verification", icon: Users, paths: ["/admin/users", "/admin/utility-verifications", "/admin/company-verifications", "/admin/verifications", "/admin/freelancers", "/admin/employers"] },
  { href: "/admin/jobs", label: "Jobs & Services", icon: Briefcase, paths: ["/admin/jobs", "/admin/gigs", "/admin/projects", "/admin/applications"] },
  { href: "/admin/categories", label: "Category Tagger", icon: Tags, paths: ["/admin/categories"] },
]

const tools = [
  ["/admin/social", "Social Posts"], ["/admin/affiliates", "Affiliates"],
  ["/admin/special-grants", "Special Grants"], ["/admin/notices", "Notices"],
  ["/admin/broadcast", "Broadcast"], ["/admin/revenue", "Payment Records"],
  ["/admin/advertisements", "Ads & Banners"], ["/admin/moderation", "Moderation"],
  ["/admin/support", "Support"],
]

const sectionLinks: Record<string, [string, string][]> = {
  "/admin/users": [["/admin/users", "Users"], ["/admin/utility-verifications", "Badge Approvals"], ["/admin/company-verifications", "Company Verification"], ["/admin/verifications", "Legacy Reviews"], ["/admin/freelancers", "Freelancers"], ["/admin/employers", "Employers"]],
  "/admin/jobs": [["/admin/jobs", "Jobs"], ["/admin/gigs", "Services"], ["/admin/projects", "Projects"], ["/admin/applications", "Applications"]],
}

export default function AdminSidebar() {
  const pathname = usePathname()
  const active = core.find(section => section.paths.some(path => pathname === path || (path !== "/admin" && pathname.startsWith(path + "/"))))
  const moreActive = tools.some(([href]) => pathname === href)
  const sublinks = active && sectionLinks[active.href]

  return <aside className="self-start border-b border-slate-200 bg-white px-3 py-3 text-slate-900 md:sticky md:top-0 md:max-h-dvh md:overflow-y-auto md:border-b-0 md:border-r md:px-4 md:py-5">
    <div className="mb-4 flex items-center justify-between gap-2 md:flex-wrap">
      <Link href="/admin" className="font-extrabold">GigWay <span className="text-indigo-700">Admin</span></Link>
      <Link href="/" className="rounded-md px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100">Back to site</Link>
    </div>
    <nav aria-label="Admin navigation" className="grid grid-cols-3 gap-1 md:grid-cols-1">
      {core.map(({ href, label, icon: Icon }) => <Link key={href} href={href}
        aria-current={active?.href === href ? "location" : undefined}
        className={`flex min-h-11 items-center gap-2 rounded-xl px-2 py-2 text-xs font-semibold sm:text-sm ${active?.href === href ? "bg-indigo-50 text-indigo-800" : "text-slate-700 hover:bg-slate-100"}`}>
        <Icon className="h-4 w-4 shrink-0 text-indigo-700" aria-hidden="true" />{label}
      </Link>)}
    </nav>
    {sublinks && <nav aria-label={active.label} className="mt-3 flex flex-wrap gap-1 border-t border-slate-200 pt-3 md:flex-col">
      {sublinks.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
        className={`rounded-lg px-2 py-2 text-xs font-medium ${pathname === href ? "bg-slate-100 text-slate-900" : "text-slate-700 hover:bg-slate-100"}`}>{label}</Link>)}
    </nav>}
    <details key={pathname} open={moreActive || undefined} className="mt-3 border-t border-slate-200 pt-2">
      <summary className="cursor-pointer rounded-lg px-2 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100">More Tools</summary>
      <div className="grid grid-cols-2 gap-1 md:grid-cols-1">
        {tools.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
          className={`rounded-lg px-2 py-2 text-xs font-medium ${pathname === href ? "bg-slate-100 text-slate-900" : "text-slate-700 hover:bg-slate-100"}`}>{label}</Link>)}
      </div>
    </details>
  </aside>
}
