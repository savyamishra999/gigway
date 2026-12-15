import Link from "next/link"
import { onboardingDb } from "@/lib/onboarding/server"
import ResellService from "./ResellService"
import { uuid } from "@/lib/marketplace/applications"
import { freelancerDirectory, maskedFreelancer } from "@/lib/marketplace/freelancer-talent"
import { surface } from "./WorkspaceUI"
import TalentShare from "./TalentShare"

export default async function FreelancerCatalog({ owner, after, partnerName }: { owner: string; after?: string; partnerName: string }) {
  let query = freelancerDirectory().neq("id", owner).order("id").limit(25)
  if (uuid(after)) query = query.gt("id", after)
  const { data, error } = await query
  const profiles = data?.slice(0, 24) ?? []
  const { data: services } = profiles.length ? await onboardingDb().from("gigs").select("id,price,freelancer_id")
    .in("freelancer_id", profiles.map(profile => profile.id)).eq("status", "active").order("id").limit(200) : { data: [] }
  const featured = new Map<string, NonNullable<typeof services>[number]>()
  for (const service of services ?? []) {
    if (!featured.has(service.freelancer_id)) featured.set(service.freelancer_id, service)
  }
  return <section className="space-y-4">
    <h2 className="text-xl font-bold">Share Freelancer Portfolios</h2>
    {error ? <p role="alert">Freelancers could not be loaded.</p> : profiles.length === 0 ? <p>No opted-in freelancers are available.</p> :
      <div className="grid gap-3 sm:grid-cols-2">{profiles.map(profile => {
        const card = maskedFreelancer(profile)
        const href = "/talent/freelancer/" + profile.id + "?ref=" + owner
        const service = featured.get(profile.id)
        return <article className={surface} key={profile.id}>
          <h3 className="font-bold">{card.firstName}</h3>
          <p className="text-sm text-slate-600">{card.location}</p>
          {card.skills.length > 0 && <p className="my-2 text-sm">{card.skills.join(" · ")}</p>}
          <TalentShare href={href} />
          {service && <details className="mt-3 space-y-2 border-t pt-3">
            <summary className="cursor-pointer text-sm font-bold text-indigo-700">Share with a custom service margin</summary>
            <ResellService listing={{ id: service.id, price: Number(service.price), title: "Masked freelancer portfolio", description: null }} partner={partnerName} talent={profile.id} />
          </details>}
        </article>
      })}</div>}
    {data && data.length > 24 && <Link className="font-bold text-brand-indigo underline" href={"/dashboard/gig-partner?tab=freelancers&after=" + profiles.at(-1)?.id + "#work"}>Next freelancers</Link>}
  </section>
}
