import { notFound, redirect } from "next/navigation"
import PaidBooking from "@/components/marketplace/PaidBooking"
import { uuid } from "@/lib/marketplace/applications"
import { onboardingDb } from "@/lib/onboarding/server"
import { marketplaceSmokeService } from "@/lib/marketplace/payment"
import { returningServiceOffer } from "@/lib/marketplace/returning-referral"
export const metadata = { robots: { index: false, follow: false } }

export default async function Checkout({searchParams}:{searchParams:Promise<{service?:string}>}){
  const {service}=await searchParams
  if(!uuid(service))notFound()
  const smoke = marketplaceSmokeService()
  const testing = smoke === service
  const {data}=await onboardingDb().from("gigs").select("id,title,price").eq("id",service).eq("status",testing?"smoke_test":"active").maybeSingle()
  if(!data)notFound()
  const offer = smoke ? null : await returningServiceOffer(service)
  if (offer) redirect("/checkout/partner/" + offer)
  const enabled=(!smoke||testing)&&["test","live"].includes(process.env.MARKETPLACE_PAYMENTS_MODE??"")
  return <main className="mx-auto max-w-2xl space-y-4 px-4 py-8">
    <h1 className="text-h2 font-bold">{data.title}</h1><p>₹{Number(data.price).toLocaleString("en-IN")}</p>
    {enabled?<PaidBooking service={data.id} enabled/>:<p>Online payment is unavailable.</p>}
  </main>
}
