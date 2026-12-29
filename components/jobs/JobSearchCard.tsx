import Link from "next/link"
import ContentTimestamp from "@/components/ui/ContentTimestamp"
import { internshipTerms } from "@/lib/marketplace/internships"

type Job = {
  id: string
  title: string
  company_name: string | null
  location: string | null
  target_district: string | null
  work_mode: string | null
  created_at: string
  salary_min: number | null
  salary_max: number | null
  listing_type: string | null
  stipend_type: string | null
  stipend_amount: number | null
  duration_months: number | null
  job_applications: { count: number }[]
  openings: number
  is_claimed: boolean
  source_note: string | null
}

const rupees = (amount: number) => "₹" + amount.toLocaleString("en-IN")

export default function JobSearchCard({ job, applied }: { job: Job; applied: boolean }) {
  const details = "/jobs/" + job.id
  const count = job.job_applications[0]?.count
  const salary = job.listing_type === "internship" ? internshipTerms(job) : job.salary_min && job.salary_max
    ? rupees(job.salary_min) + " – " + rupees(job.salary_max)
    : job.salary_min ? "From " + rupees(job.salary_min) : job.salary_max ? "Up to " + rupees(job.salary_max) : "Salary on request"
  return <article className="relative flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <Link href={details} className="absolute inset-0 rounded-2xl" aria-label={"View " + job.title} />
    <div className="grow">
      <h2 className="font-bold text-slate-900">{job.title}</h2>
      <p className="text-sm text-slate-700">{job.company_name || "Employer"}</p>
      <p className="mt-2 text-sm text-slate-600">{job.work_mode === "online" ? "Online / WFH" : job.target_district || job.location || "Location on request"}</p>
      <p className="mt-1 text-sm font-semibold text-emerald-800">{salary}</p>
    </div>
    <div className="flex flex-wrap gap-2 text-xs text-slate-600">
      <ContentTimestamp createdAt={job.created_at} />
      {job.openings > 1 && <span className="rounded-full bg-indigo-50 px-2 font-semibold text-indigo-700">{job.openings} openings</span>}
      {count != null && <span>{count < 5 ? "Be among the first 5 to apply" : count + " applied"}</span>}
    </div>
    {!job.is_claimed && <p className="text-xs text-slate-600">{job.source_note} <Link className="relative font-semibold text-indigo-700 underline" href={"/jobs/claim?job=" + job.id}>Claim or edit this listing</Link></p>}
    {applied ? <span className="rounded-xl bg-emerald-50 p-2.5 text-center text-sm font-semibold text-emerald-800">Applied</span> :
      <Link href={details + "?apply=1#apply"} className="relative rounded-xl bg-indigo-600 p-2.5 text-center text-sm font-bold text-white">Apply</Link>}
  </article>
}
