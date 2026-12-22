import { getViewer } from "@/lib/auth/server"
import { utilityDb,utilityBody,utilityJson,utilityError,UtilityError,uuid } from "@/lib/utility/server"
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
   const { data } = await db.from("utility_verifications").select("proof_path").eq("owner_id",owner).eq("status","pending").maybeSingle()
   if (!data?.proof_path) throw new UtilityError("Proof unavailable.",404)
   const link = await db.storage.from(badgeProofBucket).createSignedUrl(data.proof_path,45,{download:true})
   if (!link.data) throw new UtilityError("Proof unavailable.",503)
   return new Response(null,{status:303,headers:{Location:link.data.signedUrl,"Cache-Control":"private, no-store"}})
  }
  const {data,error}=await db.from("utility_verifications").select("owner_id,evidence,status,reason,badge_kind,proof_path").order("updated_at",{ascending:false}).limit(100)
  if(error)throw new UtilityError("Requests unavailable.",503)
  const ids=(data||[]).map(item=>item.owner_id)
  const profiles=ids.length?await db.from("profiles").select("id,username,full_name").in("id",ids):{data:[],error:null}
  if(profiles.error)throw new UtilityError("Applicant profiles unavailable.",503)
  return utilityJson({items:(data||[]).map(({proof_path,...item})=>({...item,hasProof:Boolean(proof_path),profile:profiles.data?.find(p=>p.id===item.owner_id)}))})
 }catch(e){return utilityError(e)}
}
export async function PATCH(req:Request){
 try{
  const user=await admin(),b=await utilityBody(req)
  if(!uuid(b.ownerId)||!["approved","rejected"].includes(String(b.status)))throw new UtilityError("Invalid review.")
  const reason=typeof b.reason==="string"?b.reason.trim().slice(0,1000):""
  if(reason.length<10)throw new UtilityError("Record a review reason of at least 10 characters.")
  const db = utilityDb()
  const {data,error}=await db.from("utility_verifications").update({status:b.status,reason,reviewed_by:user.id,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("owner_id",b.ownerId)
    .or(b.status === "approved" ? "status.eq.pending,badge_kind.eq.legacy" : "status.in.(pending,approved),badge_kind.eq.legacy")
    .select("owner_id,proof_path").maybeSingle()
  if(error||!data)throw new UtilityError("Review could not be saved.",503)
  const deletionPending = data.proof_path ? !await removeReviewedProof(db,data.owner_id,data.proof_path).catch(() => false) : false
  return utilityJson({success:true,deletionPending})
 }catch(e){return utilityError(e)}
}
