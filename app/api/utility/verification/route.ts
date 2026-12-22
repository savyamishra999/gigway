import { accessMode, utilityDb,utilityOwner,utilityJson,utilityError,UtilityError } from "@/lib/utility/server"
import { readSetup } from "@/lib/onboarding/server"
import { badgeProofBucket } from "@/lib/utility/verification-proof"
import { uuid } from "@/lib/utility/server"
export async function GET(){
 try{
  const db=utilityDb(),owner=await utilityOwner(db)
  const{data,error}=await db.from("utility_verifications").select("status,reason,badge_kind,reviewed_at,verification_request_key,organization_id").eq("owner_id",owner.id).maybeSingle()
  if(error)throw new UtilityError("Verification requests are unavailable.",503)
  const profile = await readSetup(owner.id)
  const company = profile?.active_role === "employer" && ["Company", "Organization / Team"].includes(profile.role_metadata?.employer?.entity)
  const kind = data && (data.status !== "rejected" || data.verification_request_key) ? data.badge_kind : company ? "company" : "talent"
  const orders = () => {
    const query = db.from("utility_orders").select("amount_paise,expires_at").eq("owner_id",owner.id).eq("mode",accessMode()).eq("product","professional_verified")
    if (data?.verification_request_key) return query.eq("verification_request_key", data.verification_request_key)
    return data?.badge_kind === "legacy" ? query.is("verification_reviewed_at", null) : query.eq("verification_reviewed_at", data?.reviewed_at ?? "")
  }
  const [order, paid, access] = data && (data.status === "approved" || data.verification_request_key) ? await Promise.all([
    orders().in("status",["creating","created"]).order("created_at",{ascending:false}).limit(1).maybeSingle(),
    data.verification_request_key ? orders().eq("status","paid").is("expires_at",null).limit(1).maybeSingle() : null,
    data.status === "approved" ? orders().eq("status","paid").gt("expires_at",new Date().toISOString()).limit(1).maybeSingle() : null,
  ]) : [null,null,null]
  if(order?.error || paid?.error || access?.error)throw new UtilityError("Checkout price is unavailable.",503)
  const companies = kind === "company" ? await db.from("organization_members").select("organization_id,organizations(name)")
    .eq("profile_id",owner.id).eq("status","active").in("member_role",["owner","admin"]) : null
  if (companies?.error) throw new UtilityError("Company pages could not be loaded.",503)
  return utilityJson({request:data ? { status:data.status,reason:data.reason,organization_id:data.organization_id } : null,kind,
    companies:companies?.data ?? [],prepaid:!!data?.verification_request_key,paid:!!paid?.data,
    amount:paid?.data?.amount_paise ?? order?.data?.amount_paise ?? (kind === "company" ? 49900 : kind === "legacy" ? 29900 : 19900),access:access?.data ?? null})
 }catch(e){return utilityError(e)}
}
export async function POST(req:Request){
 try{
  if (req.headers.get("origin") !== new URL(req.url).origin) throw new UtilityError("Invalid origin.",403)
  if (Number(req.headers.get("content-length")) > 3_200_000) throw new UtilityError("Choose a proof up to 3 MB.",413)
  const db=utilityDb(),owner=await utilityOwner(db),form=await req.formData()
  const profile = await readSetup(owner.id)
  if (!profile?.active_role || !profile.unlocked_roles.includes(profile.active_role)) throw new UtilityError("Complete your role setup first.",403)
  const current=await db.from("utility_verifications").select("status,proof_path,badge_kind,verification_request_key,organization_id").eq("owner_id",owner.id).maybeSingle()
  if(current.error)throw new UtilityError("Verification requests are unavailable.",503)
  if(current.data&&current.data.status!=="rejected")throw new UtilityError("Your request has already been submitted.",409)
  if (current.data?.proof_path) throw new UtilityError("Your previous document is being removed. Try again later.",409)
  const retryKey = current.data?.verification_request_key
  const kind = retryKey ? current.data!.badge_kind
    : profile.active_role === "employer" && ["Company","Organization / Team"].includes(profile.role_metadata?.employer?.entity) ? "company" : "talent"
  const organization = retryKey ? current.data!.organization_id : form.get("organization")
  if (kind === "company") {
    if (!uuid(organization)) throw new UtilityError("Choose one of your company pages.")
    const membership = await db.from("organization_members").select("organization_id").eq("profile_id",owner.id)
      .eq("organization_id",organization).eq("status","active").in("member_role",["owner","admin"]).maybeSingle()
    if (!membership.data) throw new UtilityError("Only a page owner or admin can request its badge.",403)
  }
  const allowed = kind === "company" ? ["GST","Udyam","Visiting card","Shop photo"] : ["Redacted professional ID","Redacted identity proof"]
  const type = String(form.get("type") ?? "")
  const proof = form.get("proof")
  if (!allowed.includes(type) || !(proof instanceof File) || proof.size < 8 || proof.size > 3_145_728) throw new UtilityError("Choose a PDF, JPEG or PNG proof up to 3 MB.")
  const marker = Buffer.from(await proof.slice(0,8).arrayBuffer()).toString("hex")
  const mime = marker.startsWith("255044462d") ? "application/pdf" : marker.startsWith("ffd8ff") ? "image/jpeg" : marker === "89504e470d0a1a0a" ? "image/png" : null
  if (!mime || proof.type !== mime) throw new UtilityError("The document format could not be verified.")
  const path = owner.id + "/" + crypto.randomUUID()
  const storage = db.storage.from(badgeProofBucket)
  const upload = await storage.upload(path, proof, { contentType: mime })
  if (upload.error) throw new UtilityError("Could not upload your proof.",503)
  const fields = { evidence: type, badge_kind: kind, organization_id: kind === "company" ? organization : null, proof_path: path,
    verification_request_key:retryKey ?? crypto.randomUUID(), document_deleted_at:null, status:"pending", reason:null, reviewed_by:null, reviewed_at:null, updated_at:new Date().toISOString() }
  const {error,data}=current.data
   ? await db.from("utility_verifications").update(fields).eq("owner_id",owner.id).eq("status","rejected").is("proof_path",null).select("owner_id").maybeSingle()
   : await db.from("utility_verifications").insert({owner_id:owner.id,...fields}).select("owner_id").maybeSingle()
  if (!error && !data || error?.code === "23505") await storage.remove([path])
  if(error || !data)throw new UtilityError("Your request could not be saved.",503)
  return utilityJson({success:true})
 }catch(e){return utilityError(e)}
}
