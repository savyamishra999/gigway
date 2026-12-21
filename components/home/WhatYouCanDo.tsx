import Link from "next/link"
import { ArrowRight, Briefcase, GraduationCap, Search, Sparkles } from "lucide-react"

const PATHS = [
  { icon: Briefcase, title: "Hire Talent / Post Work", desc: "Find professionals or post work as a company or individual.", href: "/work", cta: "Hire or post work" },
  { icon: Sparkles, title: "Offer Freelance Services", desc: "Create online gigs and help customers discover your skills.", href: "/gigs/new", cta: "Offer a service" },
  { icon: Search, title: "Find a Job", desc: "Browse local and remote jobs.", href: "/jobs", cta: "Browse jobs" },
  { icon: GraduationCap, title: "Find an Internship", desc: "Explore paid and certificate internships.", href: "/jobs?type=internship", cta: "Browse internships" },
]

export default function WhatYouCanDo({ query = "" }: { query?: string }) {
  return (
    <section className="bg-slate-50 py-8 sm:py-12">
      <div className="container mx-auto max-w-7xl px-4">
        <div className="mb-7 sm:mb-10">
          <h2 className="text-xl font-bold sm:text-2xl text-brand-midnight">Choose how you want to use GigWay</h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {PATHS.map((path, index) => {
            const Icon = path.icon
            return (
              <article key={path.title}
                className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-brand-indigo/50 focus-visible:outline-brand-indigo">
                <div className={`mb-3 grid size-10 place-items-center rounded-xl ${["bg-indigo-100 text-indigo-700","bg-violet-100 text-violet-700","bg-amber-100 text-amber-800","bg-emerald-100 text-emerald-800"][index]}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-brand-midnight mb-2">{path.title}</h3>
                <p className="text-brand-slate text-xs leading-5 mb-3 sm:text-sm">{path.desc}</p>
                <Link href={path.href.startsWith("/jobs") && query ? path.href + (path.href.includes("?") ? "&" : "?") + query : path.href} className="mt-auto inline-flex items-center gap-1 text-brand-indigo text-xs sm:text-sm font-semibold">
                  {path.cta}
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 group-hover:translate-x-1 transition-transform" />
                </Link>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
