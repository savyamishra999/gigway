import Link from "next/link"
import { onboardingDb } from "@/lib/onboarding/server"
import { uuid } from "@/lib/marketplace/applications"
import { maskedCandidateFields } from "@/lib/marketplace/candidate-pitches"
import { candidateTypes, qualifications, isCandidateType } from "@/lib/marketplace/candidate-terms"
import { indiaLocation, indiaStates } from "@/lib/marketplace/india-location"
import IndiaLocationSelect from "./IndiaLocationSelect"
import MaskedCandidate from "./MaskedCandidate"
import ShareCandidate from "./ShareCandidate"
import { surface } from "./WorkspaceUI"

export type CandidateFilters = { candidate_state?: string; candidate_district?: string; qualification?: string; candidate_type?: string; skill?: string; after?: string }

const path = "/dashboard/gig-partner"
const field = "min-h-11 min-w-0 rounded-lg border border-brand-borderLight bg-white px-3 text-sm"

export default async function CandidateCatalog({ owner, filters }: { owner: string; filters: CandidateFilters }) {
  const pair = indiaLocation(filters.candidate_state, filters.candidate_district)
  const state = indiaStates.some(region => region.state === filters.candidate_state) ? filters.candidate_state : ""
  const qualification = typeof filters.qualification === "string" && qualifications.includes(filters.qualification) ? filters.qualification : ""
  const type = isCandidateType(filters.candidate_type) ? filters.candidate_type : ""
  const skill = typeof filters.skill === "string" ? filters.skill.trim().slice(0, 60).replace(/[%_\\]/g, "") : ""
  let query = onboardingDb().from("marketplace_pitch_directory").select(maskedCandidateFields).neq("id", owner).order("id").limit(25)
  if (state) query = query.eq("home_state", state)
  if (pair) query = query.eq("home_district", pair.district)
  if (qualification) query = query.eq("highest_qualification", qualification)
  if (type) query = query.in("candidate_type", type === "both" ? ["both"] : [type, "both"])
  if (skill) query = query.ilike("skills_search", "%" + skill + "%")
  if (uuid(filters.after)) query = query.gt("id", filters.after)
  const [{ data, error }, history] = await Promise.all([
    query,
    onboardingDb().from("marketplace_candidate_pitches").select("slug,created_at,marketplace_pitch_invites(status)")
      .eq("partner_id", owner).order("created_at", { ascending: false }).limit(20),
  ])
  const results = data?.slice(0, 24) ?? []
  const next = new URLSearchParams({ tab: "candidates", candidate_state: state || "", candidate_district: pair?.district || "", qualification, candidate_type: type, skill })
  next.set("after", results.at(-1)?.id || "")

  return <section className="space-y-4">
    <h2 className="text-xl font-bold">Share Candidates &amp; Interns</h2>
    <form action={path} className={`${surface} space-y-3`}>
      <input type="hidden" name="tab" value="candidates" />
      <IndiaLocationSelect initial={state ? { state, district: pair?.district } : null} stateName="candidate_state" districtName="candidate_district" required={false} />
      <div className="grid gap-2 sm:grid-cols-3">
        <select name="qualification" aria-label="Highest qualification" className={field} defaultValue={qualification}>
          <option value="">All qualifications</option>{qualifications.map(item => <option key={item}>{item}</option>)}
        </select>
        <select name="candidate_type" aria-label="Candidate type" className={field} defaultValue={type}>
          <option value="">All opportunity types</option>{Object.entries(candidateTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <input name="skill" aria-label="Skill" placeholder="Search by skill" defaultValue={skill} maxLength={60} className={field} />
      </div>
      <button className="min-h-11 rounded-lg bg-brand-indigo px-4 font-bold text-white">Find candidates</button>
    </form>
    {error ? <p role="alert">Candidates could not be loaded.</p> : !results.length ? <p>No opted-in candidates match these filters.</p> :
      <div className="grid gap-3 sm:grid-cols-2">
        {results.map(profile => <article className={`${surface} space-y-4`} key={profile.id}>
          <MaskedCandidate profile={profile} />
          <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">75% Commission on eligible hires</span>
          <ShareCandidate candidate={profile.id} />
        </article>)}
      </div>}
    {data && data.length > 24 && <Link className="font-bold text-brand-indigo underline" href={path + "?" + next + "#work"}>Next candidates</Link>}
    {history.data?.some(pitch => pitch.marketplace_pitch_invites.length) && <section className="space-y-2 rounded-xl border bg-white p-4">
      <h3 className="font-bold">Recent candidate referral activity</h3>
      <ul className="space-y-1 text-sm">{history.data.filter(pitch => pitch.marketplace_pitch_invites.length).map(pitch => {
        const invites = pitch.marketplace_pitch_invites
        return <li key={pitch.slug}>Pitch {pitch.slug.slice(0, 8)} · {invites.length} interview requests · {invites.filter(invite => invite.status === "accepted").length} accepted</li>
      })}</ul>
    </section>}
  </section>
}
