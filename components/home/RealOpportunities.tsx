"use client"

import { useState } from "react"
import Link from "next/link"
import { internshipTerms } from "@/lib/marketplace/internships"

type Job = {
  id: string; title: string; company_name: string | null; location: string | null
  salary_min: number | null; salary_max: number | null
  stipend_type?: string | null; stipend_amount?: number | null; duration_months?: number | null
}
type Identity = { full_name: string | null }
type Gig = { id: string; title: string; price: number; delivery_days: number | null; category: string | null; profiles: Identity | Identity[] | null }

type Project = { id: string; title: string; category: string | null; budget: number | null }

const tabs = [
  { key: "gigs", label: "Freelance Services", href: "/gigs?" },
  { key: "jobs", label: "Jobs (Local & Remote)", href: "/jobs?" },
  { key: "projects", label: "Projects", href: "/projects" },
  { key: "internships", label: "Internships (Paid & Certificate)", href: "/jobs?type=internship&" },
] as const

const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value)
const card = "flex min-w-0 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm hover:border-indigo-300"

export default function RealOpportunities({ jobs, internships, gigs, projects, query }: { jobs: Job[]; internships: Job[]; gigs: Gig[]; projects: Project[]; query: string }) {
  const [selected, choose] = useState<(typeof tabs)[number]["key"]>("gigs")
  const current = tabs.find(tab => tab.key === selected)!
  const available = { gigs: gigs.length, jobs: jobs.length, internships: internships.length, projects: projects.length }

  return <section id="live-opportunities" className="scroll-mt-32 bg-slate-50 px-4 py-8 sm:py-12">
    <div className="mx-auto max-w-7xl space-y-5">
      <h2 className="text-xl font-bold sm:text-2xl text-slate-900">Live on GigWay right now</h2>
      <div role="group" aria-label="Opportunity previews" className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 [scrollbar-width:thin]">
        {tabs.map(tab => <button key={tab.key} type="button" aria-pressed={selected === tab.key} onClick={() => choose(tab.key)}
          className={`min-h-10 shrink-0 rounded-lg px-3 text-sm font-semibold ${selected === tab.key ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-indigo-50"}`}>{tab.label}</button>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {selected === "gigs" ? gigs.map(gig => {
          const provider = Array.isArray(gig.profiles) ? gig.profiles[0] : gig.profiles
          return <Link key={gig.id} href={"/gigs/" + gig.id} className={card}>
            <h3 className="break-words font-bold">{gig.title}</h3>
            <p className="text-sm text-slate-600">{provider?.full_name || gig.category || "Freelance service"}</p>
            <p className="mt-auto font-bold text-indigo-700">{money(gig.price)}{gig.delivery_days ? " · " + gig.delivery_days + " days" : ""}</p>
          </Link>
        }) : selected === "projects" ? projects.map(project => <Link key={project.id} href={"/projects/" + project.id} className={card}>
          <h3 className="break-words font-bold">{project.title}</h3>
          <p className="text-sm text-slate-600">{project.category || "Custom project"}</p>
          {project.budget != null && <p className="mt-auto font-bold text-indigo-700">{money(project.budget)}</p>}
        </Link>) : (selected === "jobs" ? jobs : internships).map(item => <Link key={item.id} href={"/jobs/" + item.id} className={card}>
          <h3 className="break-words font-bold">{item.title}</h3>
          <p className="text-sm text-slate-600">{[item.company_name, item.location].filter(Boolean).join(" · ") || "GigWay employer"}</p>
          <p className="mt-auto font-bold text-indigo-700">{selected === "internships" ? internshipTerms(item) : item.salary_min ? "From " + money(item.salary_min) : item.salary_max ? "Up to " + money(item.salary_max) : ""}</p>
        </Link>)}
        {!available[selected] && <p className="text-slate-600">No matching {selected === "gigs" ? "services" : selected} right now.</p>}
      </div>
      <Link href={selected === "projects" ? current.href : current.href + query} className="inline-block rounded-lg border border-indigo-200 bg-white px-4 py-2 text-sm font-bold text-indigo-700">Browse {selected === "gigs" ? "services" : selected}</Link>
    </div>
  </section>
}
