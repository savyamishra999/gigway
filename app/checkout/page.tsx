import { notFound } from "next/navigation"
import PaidBooking from "@/components/marketplace/PaidBooking"
import { uuid } from "@/lib/marketplace/applications"
import { onboardingDb } from "@/lib/onboarding/server"

export default async function Checkout({searchParams}:{searchParams:Promise<{service?:string}>}){
  const {service}=await searchParams
  if(!uuid(service))notFound()
  const {data}=await onboardingDb().from("gigs").select("id,title,price").eq("id",service).eq("status","active").maybeSingle()
  if(!data)notFound()
  const enabled=["test","live"].includes(process.env.MARKETPLACE_PAYMENTS_MODE??"")
  return <main className="mx-auto max-w-2xl space-y-4 px-4 py-8">
    <h1 className="text-h2 font-bold">{data.title}</h1><p>₹{Number(data.price).toLocaleString("en-IN")}</p>
    {enabled?<PaidBooking service={data.id} enabled/>:<p>Online payment is unavailable.</p>}
  </main>
}
