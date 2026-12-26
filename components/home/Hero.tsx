import Link from "next/link"
import { ArrowRight, BriefcaseBusiness, GraduationCap, Layers3 } from "lucide-react"

const lanes = [
  { icon: Layers3, label: "Freelance Services", detail: "Book designers, developers and more", href: "/gigs?", color: "bg-violet-100 text-violet-700" },
  { icon: BriefcaseBusiness, label: "Jobs (Local & Remote)", detail: "Find your next role or hire talent", href: "/jobs?", color: "bg-indigo-100 text-indigo-700" },
  { icon: GraduationCap, label: "Internships (Paid & Certificate)", detail: "Build hands-on experience", href: "/jobs?type=internship&", color: "bg-emerald-100 text-emerald-800" },
]

export default function Hero({ query = "" }: { query?: string }) {
  return <section className="bg-slate-50 px-3 pb-5 pt-3 sm:px-6 sm:pb-8">
    <div className="mx-auto grid max-w-7xl gap-3 lg:grid-cols-[1.25fr_1fr]">
      <div className="rounded-3xl bg-gradient-to-br from-indigo-700 via-indigo-900 to-slate-950 p-5 text-white shadow-sm sm:p-9">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">Work, Hire &amp; Earn</h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-indigo-100 sm:text-lg">Hire talent as an individual, company or organization. Find freelance work, jobs and internships.</p>
        <div className="mt-5 flex flex-wrap gap-2.5">
          <Link href="/login?mode=join&intent=employer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-indigo-900 hover:bg-indigo-50">Hire Talent <ArrowRight aria-hidden="true" className="size-4" /></Link>
          <Link href="#choose-marketplace-path" className="inline-flex min-h-11 items-center rounded-xl border border-white/30 px-4 text-sm font-bold text-white hover:bg-white/10">Work on GigWay</Link>
        </div>
      </div>
      <nav aria-label="Browse opportunities" className="grid gap-2">
        {lanes.map(({ icon: Icon, label, detail, href, color }) => <Link href={href + query} key={label}
          className="flex min-h-16 min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-sm hover:border-indigo-300 sm:p-4">
          <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${color}`}><Icon aria-hidden="true" className="size-5" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-bold sm:text-base">{label}</span><span className="block text-xs text-slate-600 sm:text-sm">{detail}</span></span>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-indigo-600" />
        </Link>)}
      </nav>
    </div>
  </section>
}
