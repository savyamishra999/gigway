import { notFound } from "next/navigation"
import Link from "next/link"
import { onboardingDb } from "@/lib/onboarding/server"
import RecordPartnerClick from "@/components/marketplace/RecordPartnerClick"
import ServiceOrderAction from "@/components/marketplace/ServiceOrderAction"
import PaidBooking from "@/components/marketplace/PaidBooking"

export default async function PartnerCheckout({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!/^[a-f0-9]{24}$/.test(slug)) notFound()
  const db = onboardingDb()
  const { data: link, error } = await db.from("gig_partner_links").select("item_id,item_type,final_price").eq("slug", slug).maybeSingle()
  if (error) throw new Error("Could not load this offer.")
  if (!link || link.item_type !== "service") notFound()
  const { data: service } = await db.from("gigs").select("title,description").eq("id", link.item_id).eq("status", "active").maybeSingle()
  if (!service) notFound()
  return <main className="mx-auto max-w-2xl space-y-5 px-4 py-10">
    <RecordPartnerClick slug={slug} />
    <h1 className="text-h2 font-extrabold">{service.title}</h1>
    <p className="whitespace-pre-wrap">{service.description}</p>
    <p className="text-xl font-bold">₹{Number(link.final_price).toLocaleString("en-IN")}</p>
    {["test","live"].includes(process.env.MARKETPLACE_PAYMENTS_MODE ?? "") ?
      <PaidBooking service={link.item_id} slug={slug} enabled /> :
      <ServiceOrderAction action="request" label="Request booking" service={link.item_id} slug={slug} />}
    <Link className="inline-block font-bold text-brand-indigo underline" href={"/gigs/" + link.item_id}>View service details</Link>
  </main>
}
