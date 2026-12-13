import { adminViewer } from "@/lib/admin/access"
import { onboardingDb } from "@/lib/onboarding/server"
import { uuid } from "@/lib/marketplace/applications"

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}) {
  if (!await adminViewer()) return new Response(null,{status:403})
  const {id} = await params
  if (!uuid(id)) return new Response(null,{status:404})
  const db = onboardingDb()
  const {data} = await db.from("payout_requests").select("user_id,qr_code_url").eq("id",id).maybeSingle()
  if (!data?.qr_code_url?.startsWith(data.user_id+"/payout/")) return new Response(null,{status:404})
  const result = await db.storage.from("marketplace-payout-qr").download(data.qr_code_url)
  if (!result.data) return new Response(null,{status:404})
  return new Response(result.data,{headers:{"Content-Type":"image/png","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}})
}
