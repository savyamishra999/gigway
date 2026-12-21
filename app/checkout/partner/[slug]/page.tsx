import { notFound, redirect } from "next/navigation"
import { onboardingDb } from "@/lib/onboarding/server"

export default async function ArchivedPartnerOffer({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!/^[a-f0-9]{24}$/.test(slug)) notFound()
  const { data, error } = await onboardingDb().from("gig_partner_links")
    .select("item_id").eq("slug", slug).eq("item_type", "service").maybeSingle()
  if (error) throw new Error("Could not open this service.")
  if (!data) notFound()
  redirect("/gigs/" + data.item_id)
}
