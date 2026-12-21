import { onboardingDb } from "@/lib/onboarding/server"
import type { ListingFilter } from "@/lib/marketplace/filter"
import PurchaseButton from "./PurchaseButton"
import UnlockContact from "./UnlockContact"
import { surface } from "./WorkspaceUI"
import VijoxPlayer from "@/components/social/VijoxPlayer"

export default async function DirectTalent({ owner, filter }: { owner: string; filter: ListingFilter }) {
  const db = onboardingDb()
  let candidates = db.from("profiles").select("id,full_name,avatar_url,home_district,home_state,role_metadata")
    .eq("is_banned", false).eq("allow_recruiter_unlock", true).not("direct_contact_consent_at", "is", null)
    .overlaps("unlocked_roles", ["job_seeker", "intern", "freelancer"]).neq("id", owner)
  if (filter.mode === "local") {
    candidates = candidates.eq("home_state", filter.location?.state ?? "").eq("home_district", filter.location?.district ?? "")
  }
  const [balance, profiles, boosts, pricing] = await Promise.all([
    db.rpc("marketplace_credit_balance", { p_owner: owner }),
    candidates.order("id").limit(60),
    db.from("marketplace_active_boosts").select("owner_id").eq("product", "talent_boost").limit(100),
    db.from("marketplace_pricing").select("credits_10_paise,credits_35_paise,credits_100_paise").eq("singleton", true).maybeSingle(),
  ])
  const enabled = ["test", "live"].includes(process.env.MARKETPLACE_PAYMENTS_MODE ?? "")
  const boosted = new Set((boosts.data ?? []).map(row => row.owner_id))
  const cards = (profiles.data ?? []).flatMap(profile => {
    const card = profile.role_metadata?.job_seeker?.smart_card ?? profile.role_metadata?.intern?.smart_card ?? profile.role_metadata?.freelancer?.smart_card
    return card ? [{ profile, card }] : []
  }).sort((left, right) => Number(boosted.has(right.profile.id)) - Number(boosted.has(left.profile.id))).slice(0, 24)
  const voices = cards.length ? await db.from("marketplace_smart_card_voice").select("owner_id,duration_seconds")
    .in("owner_id", cards.map(({ profile }) => profile.id)).eq("share_with_employers", true) : null
  const durations = new Map((voices?.data ?? []).map(voice => [voice.owner_id, Number(voice.duration_seconds)]))
  return <section className="space-y-4" aria-label="Talent recommendations">
    <div className={surface}>
      <h2 className="text-xl font-bold">Available unlock credits · {balance.error ? "Unavailable" : balance.data}</h2>
      <p className="my-2 text-sm text-slate-600">Credit packs expire after 30 days.</p>
      <div className="flex flex-wrap gap-2">
        {(["credits_10", "credits_35", "credits_100"] as const).map(product => <PurchaseButton key={product} product={product} enabled={enabled && Boolean(pricing.data)} label={`${product.split("_")[1]} unlocks (INR ${Number(pricing.data?.[`${product}_paise`]) / 100})`} />)}
      </div>
    </div>
    <h2 className="text-xl font-bold">Recommended talent</h2>
    {profiles.error ? <p role="alert">Talent could not be loaded.</p> : !cards.length ? <p>No matching talent has opted into contact sharing yet.</p> :
      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map(({ profile, card }) => <article key={profile.id} className={surface}>
          <h3 className="font-bold">{profile.full_name || "GigWay professional"}</h3>
          <p className="text-sm text-slate-600">{[profile.home_district, profile.home_state].filter(Boolean).join(", ")}</p>
          <p className="text-sm">{card.qualification} · {card.experience}</p>
          {Array.isArray(card.skills) && <p className="my-2 text-sm">{card.skills.join(", ")}</p>}
          {durations.has(profile.id) && <VijoxPlayer src={"/api/marketplace/smart-voice?owner=" + profile.id}
            duration={durations.get(profile.id)} name="Voice intro" />}
          <UnlockContact candidate={profile.id} />
        </article>)}
      </div>}
  </section>
}
