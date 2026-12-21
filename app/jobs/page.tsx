import { onboardingDb } from "@/lib/onboarding/server"
import MarketplaceModeSwitch from "@/components/marketplace/MarketplaceMode"
import { filterListings, listingQueryParams, type LocationParams } from "@/lib/marketplace/filter"
import { listingFilter } from "@/lib/marketplace/filter-server"
import { readSetup } from "@/lib/onboarding/server"
import { createClient } from "@/lib/supabase/server"
import JobsClient from "@/components/jobs/JobsClient"
import BannerAd from "@/components/ads/BannerAd"
import { fetchAd } from "@/lib/ads"
import Link from "next/link"
import type { Metadata } from "next"

export const metadata: Metadata = {
  alternates: { canonical: "https://www.gigway.in/jobs" },
  title: "Jobs | GigWay",
  description: "Find full-time, part-time, remote and contract job opportunities. Explore services and hiring opportunities on GigWay.",
  openGraph: {
    title: "Jobs | GigWay",
    description: "GigWay's global job board — full-time, remote, contract. Free basic profile creation.",
    type: "website",
  },
}

export default async function JobsPage({ searchParams }: { searchParams: Promise<LocationParams & { type?: string }> }) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  const params = await searchParams
  const requestedFilter = await listingFilter(params)
  const profile = requestedFilter.mode === "local" && !requestedFilter.location && user ? await readSetup(user.id) : null
  const filter = profile ? await listingFilter(params, profile) : requestedFilter
  const listingType = params.type === "internship" ? "internship" : "job"
  const query = listingQueryParams(filter).toString()
  const boosts = await onboardingDb().from("marketplace_active_boosts").select("target_id").eq("product", "featured_job").limit(100)
  const featuredIds = (boosts.data ?? []).flatMap(row => row.target_id ? [row.target_id] : [])
  const pinned = featuredIds.length ? await filterListings(supabase.from("jobs")
    .select("id,title,company_name,location,job_type,listing_type,stipend_type,stipend_amount,duration_months,salary_min,salary_max,skills_required,experience_required,created_at,is_featured,featured_until,client_id,profiles:client_id(is_verified)")
    .eq("status", "active").eq("listing_type", listingType).in("id", featuredIds), filter)
    .order("created_at", { ascending: false }).limit(15) : { data: [] }
  const { data: initialJobs, error: jobsError } = await filterListings(supabase.from("jobs")
      .select("id, title, company_name, location, job_type, listing_type, stipend_type, stipend_amount, duration_months, salary_min, salary_max, skills_required, experience_required, created_at, is_featured, featured_until, client_id, profiles:client_id(is_verified)")
      .eq("status", "active").eq("listing_type", listingType), filter)
      .order("is_featured", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(51)

  if (jobsError) throw new Error("Job listings could not be loaded. Please try again.")

  let canPostJob   = false
  let isJobSeeker  = false
  let isCompany    = false

  let roles: string[] = []
  let fwType: string | null = null
  let htType: string | null = null

  if (user) {
    const { data: profile } = await supabase
      .from("own_profiles")
      .select("user_roles, hire_talent_type, find_work_type")
      .eq("id", user.id)
      .single()

    roles   = (profile?.user_roles as string[] | null) ?? []
    fwType  = profile?.find_work_type ?? null
    htType  = profile?.hire_talent_type ?? null

    canPostJob  = roles.includes("hire_talent") && htType === "company"
    isCompany   = canPostJob
    isJobSeeker = roles.includes("find_work") && (fwType === "job_seeker" || fwType === "both")
  }

  const ad = await fetchAd("jobs", roles, fwType, htType)

  const subheading = isJobSeeker
    ? "Browse opportunities matched to your skills — apply in one click"
    : isCompany
    ? "Browse all active listings or post a new job for qualified candidates"
    : "Full-time, part-time, remote and contract roles from companies around the world"

  return (
    <div className="min-h-screen bg-brand-ivory">
      {/* Header */}
      <div className="bg-white border-b border-brand-borderLight py-10 sm:py-14">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-h1 font-extrabold text-brand-midnight">{listingType === "internship" ? "Find an internship" : "Find your next job"}</h1>
              <p className="text-brand-slate text-body-sm sm:text-body-lg mt-2 max-w-xl">{listingType === "internship" ? "Browse paid internships and unpaid internships with certificates." : subheading}</p>
            </div>

            {/* Company: Post Job + Boost CTA */}
            {canPostJob && (
              <div className="flex items-center gap-3 flex-shrink-0">
                <Link
                  href="/dashboard/jobs/boost"
                  className="border border-brand-coral/40 text-brand-coral font-semibold px-4 py-2.5 rounded-xl transition-colors text-sm hover:bg-brand-coral/5"
                >
                  Boost Listing
                </Link>
                <Link
                  href={listingType === "internship" ? "/jobs/new?type=internship" : "/jobs/new"}
                  className="bg-brand-indigo hover:bg-brand-indigoDark text-white font-semibold px-5 py-2.5 rounded-xl transition-all text-sm shadow-[0_4px_14px_-4px_rgba(79,70,229,.5)]"
                >
                  + Post {listingType === "internship" ? "Internship" : "Job"}
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <nav aria-label="Opportunity type" className="mb-6 flex flex-wrap gap-3">
          <Link href={"/jobs?" + query} aria-current={listingType === "job" ? "page" : undefined} className="rounded-lg border bg-white px-4 py-2 font-bold text-brand-indigo">Jobs</Link>
          <Link href={"/jobs?type=internship&" + query} aria-current={listingType === "internship" ? "page" : undefined} className="rounded-lg border bg-white px-4 py-2 font-bold text-brand-indigo">Internships</Link>
        </nav>
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 font-semibold text-red-800">
          GigWay never charges candidates for jobs. Report immediately if anyone asks for money.
        </p>
        <div className="mb-6"><MarketplaceModeSwitch /></div>
        {ad && <BannerAd ad={ad} className="mb-6" />}
        <JobsClient key={listingType + query} filter={filter} listingType={listingType}
          initialJobs={(initialJobs ?? []).slice(0, 50)} initialHasMore={(initialJobs ?? []).length > 50}
          pinnedJobs={(pinned.data ?? []).map(row => ({ ...row, is_featured: true, featured_until: null }))}
          canPostJob={canPostJob}
          isJobSeeker={isJobSeeker}
        />
      </div>
    </div>
  )
}
