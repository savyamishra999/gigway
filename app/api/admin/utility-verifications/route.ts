import { getViewer } from "@/lib/auth/server"
import { accessMode,utilityDb,utilityBody,utilityJson,utilityError,UtilityError,uuid } from "@/lib/utility/server"
import { badgeProofBucket, removeReviewedProof } from "@/lib/utility/verification-proof"
async function admin(){
 const user=await getViewer(),emails=(process.env.ADMIN_EMAILS||"").split(",").map(s=>s.trim().toLowerCase()).filter(Boolean)
 if(!user||!emails.includes((user.email||"").toLowerCase()))throw new UtilityError("Forbidden",403)
 return user
}
export async function GET(request: Request){
 try{
  await admin()
  const db = utilityDb()
  const owner = new URL(request.url).searchParams.get("proof")
  if (owner) {
   if (!uuid(owner)) throw new UtilityError("Invalid applicant.",400)
   const { data } = await db.from("utility_verifications").select("proof_path,verification_request_key").eq("owner_id",owner).eq("status","pending").maybeSingle()
   if (!data?.proof_path) throw new UtilityError("Proof unavailable.",404)
   if (data.verification_request_key) {
    const paid = await db.from("utility_orders").select("id").eq("owner_id",owner).eq("product","professional_verified")
     .eq("verification_request_key",data.verification_request_key).eq("mode",accessMode()).eq("status","paid").limit(1).maybeSingle()
    if (!paid.data) throw new UtilityError("Payment confirmation is required before review.",409)
   }
   const link = await db.storage.from(badgeProofBucket).createSignedUrl(data.proof_path,45,{download:true})
   if (!link.data) throw new UtilityError("Proof unavailable.",503)
   return new Response(null,{status:303,headers:{Location:link.data.signedUrl,"Cache-Control":"private, no-store"}})
  }
  const {data,error}=await db.from("utility_verifications").select("owner_id,evidence,status,reason,badge_kind,proof_path,verification_request_key").order("updated_at",{ascending:false}).limit(100)
  if(error)throw new UtilityError("Requests unavailable.",503)
  const ids=(data||[]).map(item=>item.owner_id)
  const profiles=ids.length?await db.from("profiles").select("id,username,full_name").in("id",ids):{data:[],error:null}
  if(profiles.error)throw new UtilityError("Applicant profiles unavailable.",503)
  const keys = (data||[]).flatMap(item=>item.verification_request_key ? [item.verification_request_key] : [])
  const payments = keys.length ? await db.from("utility_orders").select("verification_request_key")
    .in("verification_request_key",keys).eq("product","professional_verified").eq("mode",accessMode()).eq("status","paid") : null
  if(payments?.error)throw new UtilityError("Verification payments unavailable.",503)
  const paid = new Set(payments?.data?.map(item=>item.verification_request_key))
  return utilityJson({items:(data||[]).map(({proof_path,verification_request_key,...item})=>{
    const canReview = !verification_request_key || paid.has(verification_request_key)
    return {...item,canReview,hasProof:Boolean(proof_path)&&canReview,profile:profiles.data?.find(p=>p.id===item.owner_id)}
  })})
 }catch(e){return utilityError(e)}
}
export async function PATCH(req:Request){
 try{
  const user=await admin(),b=await utilityBody(req)
  if(!uuid(b.ownerId)||!["approved","rejected"].includes(String(b.status)))throw new UtilityError("Invalid review.")
  const reason=typeof b.reason==="string"?b.reason.trim().slice(0,1000):""
  if(reason.length<10)throw new UtilityError("Record a review reason of at least 10 characters.")
  const db = utilityDb()
  const {data,error}=await db.rpc("utility_review_verification",{
    p_owner:b.ownerId,p_admin:user.id,p_status:b.status,p_reason:reason,p_mode:accessMode(),
  })
  if(error?.code==="22023")throw new UtilityError(error.message,409)
  if(error||!data?.owner_id)throw new UtilityError("Review could not be saved.",503)
  const deletionPending = data.proof_path ? !await removeReviewedProof(db,data.owner_id,data.proof_path).catch(() => false) : false
  return utilityJson({success:true,deletionPending})
 }catch(e){return utilityError(e)}
}
