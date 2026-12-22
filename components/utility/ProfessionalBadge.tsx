import {utilityDb} from "@/lib/utility/server"
export default async function ProfessionalBadge({ownerId}:{ownerId:string}){
 try{
  const db=utilityDb()
  const {data:review,error:a} = await db.from("utility_verifications").select("badge_kind,reviewed_at")
   .eq("owner_id",ownerId).eq("status","approved").neq("badge_kind","company").maybeSingle()
  if(a||!review)return null
  let orders = db.from("utility_orders").select("expires_at").eq("owner_id",ownerId).eq("product","professional_verified")
   .eq("mode","live").eq("status","paid").gt("expires_at",new Date().toISOString())
  orders = review.badge_kind === "legacy" ? orders.is("verification_reviewed_at",null) : orders.eq("verification_reviewed_at",review.reviewed_at)
  const {data:order,error:b}=await orders.limit(1).maybeSingle()
  if(b||!order)return null
  return <span title="Professional profile and work evidence reviewed by GigWay" className="mt-3 inline-flex rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">✓ GigWay Verified Professional</span>
 }catch{return null}
}
