import { cookies } from "next/headers"
import { notFound } from "next/navigation"
import { getViewer } from "@/lib/auth/server"
import { onboardingDb } from "@/lib/onboarding/server"
import { cookieName, tokenHash } from "@/lib/marketplace/payment"
import { uuid } from "@/lib/marketplace/applications"
import WalletForm from "@/components/marketplace/WalletForm"

export default async function CheckoutOrder({params}:{params:Promise<{id:string}>}) {
  const {id}=await params
  if(!uuid(id)) notFound()
  const viewer=await getViewer()
  const token=(await cookies()).get(cookieName(id))?.value
  const {data}=await onboardingDb().from("orders").select("buyer_user_id,guest_token_hash,freelancer_id,payment_status,work_status,delivery_notes,total_paise,gigs(title)").eq("id",id).maybeSingle()
  if(!data) notFound()
  const seller=viewer?.id===data.freelancer_id
  const buyer=(!!viewer && viewer.id===data.buyer_user_id) || (!!token && tokenHash(token)===data.guest_token_hash)
  if(!seller&&!buyer) notFound()
  const relation=data.gigs as { title:string } | { title:string }[] | null
  const title=Array.isArray(relation)?relation[0]?.title:relation?.title
  return <main className="mx-auto max-w-2xl space-y-4 px-4 py-10">
    <h1 className="text-h2 font-extrabold">{title || "Service order"}</h1>
    <p>₹{(Number(data.total_paise)/100).toLocaleString("en-IN")} · Payment {data.payment_status}</p>
    {data.work_status && <p>Work {data.work_status.replace("_"," ")}</p>}
    {data.delivery_notes && <p className="whitespace-pre-wrap break-words">{data.delivery_notes}</p>}
    {data.payment_status==="paid" && seller && data.work_status==="in_progress" && <WalletForm endpoint="/api/marketplace/paid-work" label="Submit delivery">
      <input type="hidden" name="id" value={id}/><input type="hidden" name="action" value="delivered"/>
      <textarea aria-label="Delivery notes" name="notes" required maxLength={4000} className="block w-full rounded-lg border p-2"/>
    </WalletForm>}
    {data.payment_status==="paid" && buyer && data.work_status==="delivered" && <WalletForm endpoint="/api/marketplace/paid-work" label="Approve delivery">
      <input type="hidden" name="id" value={id}/><input type="hidden" name="action" value="approved"/>
    </WalletForm>}
  </main>
}
