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
  if (!uuid(id) || (action !== "paid" && action !== "reject")) return Response.json({ error:"Invalid payout action." },{status:400})
  const result = await onboardingDb().rpc("marketplace_finish_payout",{p_id:id,p_utr:typeof utr==="string"?utr.trim():null,p_reject:action==="reject"})
  return result.data === true ? Response.json({success:true}) : Response.json({error:"Payout could not be updated. Check its status and transaction reference."},{status:409})
}
