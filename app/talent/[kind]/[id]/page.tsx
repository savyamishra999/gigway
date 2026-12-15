import Link from "next/link"
import { notFound } from "next/navigation"
import { getViewer } from "@/lib/auth/server"
import { cookies } from "next/headers"
import { cookieName, marketplaceSmokeService, tokenHash } from "@/lib/marketplace/payment"
import { onboardingDb } from "@/lib/onboarding/server"
import PaidBooking from "@/components/marketplace/PaidBooking"
import { offerSlug } from "@/lib/marketplace/partner-attribution"
import { uuid } from "@/lib/marketplace/applications"
import { isPitchSlug } from "@/lib/marketplace/candidate-terms"
import { freelancerDirectory, maskedFreelancer } from "@/lib/marketplace/freelancer-talent"
import { currentPartnerRef, eligibleTalentPartner } from "@/lib/marketplace/returning-referral"
import CandidatePitch from "@/components/marketplace/CandidatePitch"
import { rupees, surface } from "@/components/marketplace/WorkspaceUI"

export const metadata = { title: "Masked talent card | GigWay", robots: { index: false, follow: false } }

export default async function TalentPage({ params, searchParams }: {
  params: Promise<{ kind: string; id: string }>; searchParams: Promise<{ ref?: string; book?: string }>
}) {
  const { kind, id } = await params
  if (!uuid(id) || !["job", "intern", "freelancer"].includes(kind)) notFound()
  const path = "/talent/" + kind + "/" + id
  const [query, stored] = await Promise.all([searchParams, currentPartnerRef()])
  const ref = query.ref ?? (stored?.path === path ? stored.ref : undefined)
  if (kind === "job" || kind === "intern") {
    if (!isPitchSlug(ref)) notFound()
    return <CandidatePitch slug={ref} candidate={id} kind={kind} />
  }
  const db = onboardingDb()
  const { data: offer } = offerSlug(ref) ? await db.from("gig_partner_links").select("slug,item_id,partner_id,final_price")
    .eq("slug", ref).eq("item_type", "service").maybeSingle() : { data: null }
  const [partner, profile, viewer] = await Promise.all([
    eligibleTalentPartner(offer?.partner_id ?? ref, id),
    freelancerDirectory().eq("id", id).maybeSingle(),
    getViewer(),
  ])
  if (!partner || !profile.data) notFound()
  const jar = await cookies()
  const guestOrders = jar.getAll().flatMap(({ name }) => {
    const id = name.startsWith(cookieName("")) ? name.slice(cookieName("").length) : ""
    return uuid(id) ? [id] : []
  }).slice(-30)
  const [services, paid, guest] = await Promise.all([
    db.from("gigs").select("id,price").eq("freelancer_id", id).eq("status", "active").order("id").limit(12),
    viewer ? db.from("orders").select("id").eq("buyer_user_id", viewer.id).eq("freelancer_id", id)
      .eq("payment_status", "paid").eq("mode", "live").limit(1).maybeSingle() : null,
    guestOrders.length ? db.from("orders").select("id,guest_token_hash").in("id", guestOrders)
      .eq("freelancer_id", id).is("buyer_user_id", null).eq("payment_status", "paid").eq("mode", "live") : null,
  ])
  const offeredService = offer ? await db.from("gigs").select("id").eq("id", offer.item_id)
    .eq("freelancer_id", id).eq("status", "active").maybeSingle() : null
  if (offer && !offeredService?.data) notFound()
  const guestPaid = guest?.data?.some(order => {
    const token = jar.get(cookieName(order.id))?.value
    return token && tokenHash(token) === order.guest_token_hash
  })
  const contact = paid?.data || guestPaid ? await db.from("profiles").select("full_name,mobile_number,contact_email")
    .eq("id", id).eq("allow_recruiter_unlock", true).eq("is_banned", false).maybeSingle() : null
  const card = maskedFreelancer(profile.data)
  const bookingPath = path + "?ref=" + ref
  const chosen = services.data?.find(service => service.id === query.book)
  const service = offer ? { id: offer.item_id, price: offer.final_price } : chosen
  const enabled = !marketplaceSmokeService() && ["test", "live"].includes(process.env.MARKETPLACE_PAYMENTS_MODE ?? "")
  return <main className="mx-auto max-w-xl space-y-4 px-4 py-8">
    <h1 className="text-xl font-bold">Masked Portfolio Card</h1>
    <article className={surface}>
      <h2 className="font-bold">{card.firstName}</h2>
      <p className="text-sm text-slate-600">{card.location}</p>
      {card.skills.length > 0 && <p className="mt-2 text-sm">{card.skills.join(" · ")}</p>}
      <p className="mt-3 rounded-lg bg-indigo-50 p-2 text-sm font-semibold text-indigo-800">Verified by GigWay — Contact unlocks immediately after booking confirmation.</p>
      {contact?.data && <div className="mt-3 space-y-1 border-t pt-3">
        <p className="font-bold">{contact.data.full_name}</p>
        {contact.data.mobile_number && <p>{contact.data.mobile_number}</p>}
        {contact.data.contact_email && <p>{contact.data.contact_email}</p>}
      </div>}
    </article>
    <section className={surface}>
      <h2 className="mb-2 font-bold">Book a service</h2>
      {service && enabled ? <><p className="mb-2 font-bold">{rupees(Number(service.price))}</p>
        <PaidBooking service={service.id} slug={offer?.slug} enabled returnTo={bookingPath} /></> :
        !enabled ? <p>Online payment is unavailable.</p> :
        services.error ? <p role="alert">Services could not be loaded.</p> :
        services.data.length === 0 ? <p>No active services available to book.</p> :
        <ul className="space-y-2">{services.data.map((service, index) => <li key={service.id}>
          <Link href={bookingPath + "&book=" + service.id} prefetch={false} className="font-bold text-indigo-700 underline">Book service {index + 1} · {rupees(Number(service.price))}</Link>
        </li>)}</ul>}
    </section>
  </main>
}
