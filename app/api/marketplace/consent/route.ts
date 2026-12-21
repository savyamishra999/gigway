import { applicationViewer } from "@/lib/marketplace/applications"
import { verifiedConsultant } from "@/lib/marketplace/recruiter"
import { jobCategories } from "@/lib/onboarding/roles"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({error:"Invalid origin."},{status:403})
  const viewer = await applicationViewer()
  if (!viewer) return Response.json({error:"Sign in to continue."},{status:401})
  const form = await request.formData().catch(()=>null)
  const operation=form?.get("operation")
  let updates:Record<string,unknown>
  if (operation === "direct-contact-sharing" && form?.get("enabled") === "yes") {
    const result = await viewer.db.from("profiles").update({ allow_recruiter_unlock: true, direct_contact_consent_at: new Date().toISOString() })
      .eq("id", viewer.user.id).eq("is_banned", false).is("direct_contact_consent_at", null)
    return result.error ? Response.json({ error: "Could not save your preference." }, { status: 503 }) : Response.json({ success: true })
  }
  if (operation==="stop-sharing" || operation === "direct-contact-sharing") {
    updates={allow_recruiter_unlock:false,direct_contact_consent_at:null,recruiter_consent_at:null,cv_blast_active:false,cv_blast_expires_at:null,candidate_pitch_consent_at:null,candidate_pitch_voice:false}
  } else if (operation==="share-freelancer" && viewer.profile.unlocked_roles.includes("freelancer")) {
    if (form?.get("consent") !== "yes") return Response.json({error:"Confirm consent to share your portfolio."},{status:400})
    const result = await viewer.db.from("profiles").update({allow_recruiter_unlock:true,recruiter_consent_at:new Date().toISOString()})
      .eq("id",viewer.user.id).eq("allow_recruiter_unlock",false)
    return result.error ? Response.json({error:"Could not save your preference."},{status:503}) : Response.json({success:true})
  } else if (operation==="receive" && viewer.profile.unlocked_roles.includes("consultant")) {
    const optedIn=form?.get("enabled")==="yes"
    if (optedIn && !await verifiedConsultant(viewer.user.id)) return Response.json({error:"Activate your reviewed professional badge before receiving CV alerts."},{status:403})
    const category=form?.get("category")
    if(optedIn&&(typeof category!=="string"||!jobCategories.includes(category)))return Response.json({error:"Choose a job category."},{status:400})
    updates={receive_cv_blasts:optedIn}
    if(optedIn){
      const current=await viewer.db.from("profiles").select("role_metadata").eq("id",viewer.user.id).single()
      if(current.error)return Response.json({error:"Could not load recruiter preferences."},{status:503})
      updates.role_metadata={...current.data.role_metadata,consultant:{...current.data.role_metadata.consultant,blast_category:category}}
    }
  } else return Response.json({error:"Invalid consent option."},{status:400})
  const result=await viewer.db.from("profiles").update(updates).eq("id",viewer.user.id)
  return result.error?Response.json({error:"Could not save your preference."},{status:503}):Response.json({success:true})
}
