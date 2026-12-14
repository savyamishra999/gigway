import { adminViewer } from "@/lib/admin/access"
import { onboardingDb } from "@/lib/onboarding/server"
import { uuid } from "@/lib/marketplace/applications"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || !await adminViewer()) return Response.json({ error:"Forbidden." },{status:403})
  const form = await request.formData().catch(() => null)
  const id = form?.get("id"), utr = form?.get("utr"), action = form?.get("action")
  if (action === "release-holds") {
    const result = await onboardingDb().rpc("marketplace_release_hiring_holds")
    if (result.error) return Response.json({ error: "Hold release failed." }, { status: 503 })
    return Response.json({ message: `Released ${result.data} eligible hiring holds.` })
  }
  if (action === "open-hiring-dispute" || action === "resolve-hiring-dispute") {
    if (!uuid(id)) return Response.json({ error: "Invalid hiring order." }, { status: 400 })
    const open = action === "open-hiring-dispute"
    const query = onboardingDb().from("wallet_ledger").update({ disputed_at: open ? new Date().toISOString() : null })
      .eq("source_key", "hiring:" + id).eq("type", "credit").eq("state", "hold").not("hiring_application_id", "is", null)
    const { data, error } = await (open ? query.is("disputed_at", null) : query.not("disputed_at", "is", null)).select("id").maybeSingle()
    if (error) return Response.json({ error: "Could not update dispute." }, { status: 503 })
    if (!data) return Response.json({ error: "This hold changed. Refresh the page to check its current status." }, { status: 409 })
    return Response.json({ message: open ? "Dispute opened. Automatic release is paused." : "Dispute resolved. The hold can release when eligible." })
  }
  if (action === "open-service-dispute" || action === "resolve-service-dispute") {
    if (!uuid(id)) return Response.json({ error: "Invalid service order." }, { status: 400 })
    const open = action === "open-service-dispute"
    const { data, error } = await onboardingDb().from("orders").update({ work_status: open ? "disputed" : "delivered" })
      .eq("id", id).eq("mode", "live").eq("payment_status", "paid").eq("work_status", open ? "delivered" : "disputed")
      .select("id").maybeSingle()
    if (error) return Response.json({ error: "Could not update dispute." }, { status: 503 })
    if (!data) return Response.json({ error: "The order changed. Refresh to check its status." }, { status: 409 })
    return Response.json({ message: open ? "Dispute opened. Delivery approval is paused." : "Dispute resolved. The client can review delivery again." })
  }
  if (!uuid(id) || (action !== "paid" && action !== "reject")) return Response.json({ error:"Invalid payout action." },{status:400})
  const result = await onboardingDb().rpc("marketplace_finish_payout",{p_id:id,p_utr:typeof utr==="string"?utr.trim():null,p_reject:action==="reject"})
  return result.data === true ? Response.json({success:true}) : Response.json({error:"Payout could not be updated. Check its status and transaction reference."},{status:409})
}
