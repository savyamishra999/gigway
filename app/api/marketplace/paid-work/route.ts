import { cookies } from "next/headers"
import { getViewer } from "@/lib/auth/server"
import { onboardingDb } from "@/lib/onboarding/server"
import { uuid } from "@/lib/marketplace/applications"
import { cookieName,tokenHash } from "@/lib/marketplace/payment"

export async function POST(request:Request){
  if(request.headers.get("origin")!==new URL(request.url).origin)return Response.json({error:"Invalid origin."},{status:403})
  const form=await request.formData().catch(()=>null)
  const id=form?.get("id"),action=form?.get("action"),notes=form?.get("notes")
  if(!uuid(id)||(typeof action!=="string"|| !["delivered","approved","revision","disputed"].includes(action))||(typeof notes==="string"&&notes.length>4000))return Response.json({error:"Invalid order action."},{status:400})
  const user=await getViewer(),token=(await cookies()).get(cookieName(id))?.value
  if(!user&&!token)return Response.json({error:"Order access expired."},{status:401})
  const result=await onboardingDb().rpc("marketplace_order_work",{p_owner:user?.id??null,p_id:id,p_guest_hash:token?tokenHash(token):null,p_action:action,p_delivery:typeof notes==="string"?notes:null})
  return result.data===true?Response.json({success:true}):Response.json({error:"This order action is unavailable."},{status:409})
}
