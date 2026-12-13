import { notFound } from "next/navigation"
import { setupViewer } from "@/lib/onboarding/server"
import { canReadCandidate, consentedCandidate, verifiedConsultant } from "@/lib/marketplace/recruiter"
import { uuid } from "@/lib/marketplace/applications"
import PurchaseButton from "@/components/marketplace/PurchaseButton"

export default async function TalentContact({params}:{params:Promise<{id:string}>}){
  const {id}=await params
  const {user}=await setupViewer()
  if(!uuid(id)||user.id===id||!await verifiedConsultant(user.id))notFound()
  const candidate=await consentedCandidate(id)
  if(!candidate)notFound()
  const allowed=await canReadCandidate(user.id,id)
  const enabled=["test","live"].includes(process.env.MARKETPLACE_PAYMENTS_MODE ?? "")
  return <main className="mx-auto max-w-2xl space-y-4 px-4 py-8"><h1 className="text-h2 font-bold">{candidate.full_name}</h1>
    {allowed ? <>
      <p>Mobile: {candidate.mobile_number}</p><a className="font-bold underline" href={"/api/marketplace/talent/"+id+"/resume"}>Download CV</a>
    </> : <>
      <p>Mobile: ••••••••••</p>
      <PurchaseButton product="contact" target={id} enabled={enabled}/>
      <PurchaseButton product="unlimited" enabled={enabled}/>
    </>}
  </main>
}
