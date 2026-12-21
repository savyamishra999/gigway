import OrderFiles from "@/components/marketplace/OrderFiles"
import OrderChat from "@/components/marketplace/OrderChat"
import { cookies } from "next/headers"
import { notFound } from "next/navigation"
import { getViewer } from "@/lib/auth/server"
import { onboardingDb } from "@/lib/onboarding/server"
import { cookieName, guestChatTopic, tokenHash } from "@/lib/marketplace/payment"
import { uuid } from "@/lib/marketplace/applications"
import WalletForm from "@/components/marketplace/WalletForm"

export default async function CheckoutOrder({params}:{params:Promise<{id:string}>}) {
  const {id}=await params
  if(!uuid(id)) notFound()
  const viewer=await getViewer()
  const token=(await cookies()).get(cookieName(id))?.value
  const {data}=await onboardingDb().from("orders").select("buyer_user_id,guest_token_hash,freelancer_id,payment_status,work_status,delivery_notes,auto_approve_at,revisions_requested,dispute_reason,total_paise,gigs(title)").eq("id",id).maybeSingle()
  if(!data) notFound()
  const seller=viewer?.id===data.freelancer_id
  const buyer=(!!viewer && viewer.id===data.buyer_user_id) || (!!token && tokenHash(token)===data.guest_token_hash)
  if(!seller&&!buyer) notFound()
  const relation=data.gigs as { title:string } | { title:string }[] | null
  const title=Array.isArray(relation)?relation[0]?.title:relation?.title
  return <main className="mx-auto max-w-2xl space-y-4 rounded-2xl bg-slate-50 px-4 py-10 text-slate-900">
    <h1 className="text-h2 font-extrabold">{title || "Service order"}</h1>
    <p>₹{(Number(data.total_paise)/100).toLocaleString("en-IN")} · Payment {data.payment_status}</p>
    {data.work_status && <p>Work {data.work_status.replace("_"," ")}</p>}
    {data.work_status === "delivered" && data.auto_approve_at && <p className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-900">
      Eligible for automatic approval after {new Date(data.auto_approve_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", timeZoneName: "short" })}.
    </p>}
    {data.work_status === "disputed" && data.dispute_reason && <p role="status" className="rounded-xl bg-red-50 p-3 text-red-800">{data.dispute_reason}</p>}
    {data.payment_status === "paid" && <OrderChat orderId={id} realtime={seller || viewer?.id === data.buyer_user_id}
      guestTopic={!viewer || viewer.id !== data.buyer_user_id && !seller ? guestChatTopic(data.guest_token_hash) : undefined} />}
    {data.payment_status === "paid" && <OrderFiles orderId={id} canUpload={seller && data.work_status === "in_progress"} />}
    {data.delivery_notes && <p className="whitespace-pre-wrap break-words">{data.delivery_notes}</p>}
    {data.payment_status==="paid" && seller && data.work_status==="in_progress" && <WalletForm endpoint="/api/marketplace/paid-work" label="Submit delivery">
      <input type="hidden" name="id" value={id}/><input type="hidden" name="action" value="delivered"/>
      <textarea aria-label="Delivery notes" name="notes" required maxLength={4000} className="block w-full rounded-lg border p-2"/>
    </WalletForm>}
    {data.payment_status==="paid" && buyer && data.work_status==="delivered" && <WalletForm endpoint="/api/marketplace/paid-work" label="Approve delivery">
      <input type="hidden" name="id" value={id}/><input type="hidden" name="action" value="approved"/>
    </WalletForm>}
    {data.payment_status === "paid" && buyer && data.work_status === "delivered" && <>
      {data.revisions_requested < 2 && <WalletForm endpoint="/api/marketplace/paid-work" label="Request revision">
        <input type="hidden" name="id" value={id} /><input type="hidden" name="action" value="revision" />
        <p className="text-sm">{2 - data.revisions_requested} revisions left</p>
      </WalletForm>}
      <WalletForm endpoint="/api/marketplace/paid-work" label="Raise a dispute">
        <input type="hidden" name="id" value={id} /><input type="hidden" name="action" value="disputed" />
        <textarea name="notes" aria-label="Dispute reason" placeholder="Describe the issue with this delivery" required maxLength={4000} className="w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900" />
      </WalletForm>
    </>}
  </main>
}
