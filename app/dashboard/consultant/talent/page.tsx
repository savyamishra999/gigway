import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { onboardingDb, setupViewer } from "@/lib/onboarding/server"
import { verifiedConsultant } from "@/lib/marketplace/recruiter"

export default async function ConsultantTalent({ searchParams }: { searchParams: Promise<{ city?: string; skill?: string }> }) {
  const { profile, user } = await setupViewer()
  if (!profile?.unlocked_roles.includes("consultant")) redirect("/onboarding/setup/consultant")
  const verified = await verifiedConsultant(user.id)
  const params = await searchParams
  const city = typeof params.city === "string" ? params.city.trim().slice(0, 100) : ""
  const skill = typeof params.skill === "string" ? params.skill.trim().slice(0, 100) : ""
  const db = onboardingDb()
  let query = db.from("profiles").select("id,username,full_name,tagline,city,skills")
    .eq("profile_completed", true).eq("is_private", false).eq("is_banned", false).eq("allow_recruiter_unlock", true).not("username", "is", null)
    .or("unlocked_roles.cs.{freelancer},unlocked_roles.cs.{job_seeker},user_roles.cs.{find_work}")
  if (city) query = query.eq("city", city)
  if (skill) query = query.contains("skills", [skill])
  const { data, error } = await query.order("full_name").order("id").limit(50)
  if (!data && !error) notFound()
  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-8 text-brand-midnight">
    <Link href="/dashboard/consultant" className="font-semibold text-brand-indigo underline">Consultant dashboard</Link>
    <h1 className="text-h2 font-extrabold">Talent database</h1>
    <form className="grid gap-3 sm:grid-cols-3">
      <label>City<input className="block w-full rounded-lg border p-2" name="city" defaultValue={city} maxLength={100} /></label>
      <label>Skill<input className="block w-full rounded-lg border p-2" name="skill" defaultValue={skill} maxLength={100} /></label>
      <button className="self-end rounded-lg bg-brand-indigo px-3 py-2 font-bold text-white">Filter</button>
    </form>
    {error ? <p role="alert">Talent could not be loaded.</p> : !data?.length ? <p>No matching public profiles.</p> : data.map(person => <article key={person.id} className="min-w-0 break-words rounded-xl border bg-white p-4">
      <Link href={"/u/" + person.username} className="font-bold underline">{person.full_name}</Link>
      <p>{person.tagline}</p>
      <p className="text-sm">{[person.city, ...(person.skills ?? []).slice(0, 5)].filter(Boolean).join(" · ")}</p>
      {verified ? <Link href={"/dashboard/consultant/talent/"+person.id} className="mt-2 inline-block font-bold underline">View contact options</Link> : <p>Activate a reviewed professional badge to access contact options.</p>}
    </article>)}
  </main>
}
