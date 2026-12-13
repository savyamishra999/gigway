import { getViewer } from "@/lib/auth/server"
import { onboardingDb } from "@/lib/onboarding/server"
import { uuid } from "@/lib/marketplace/applications"
import { canReadCandidate,consentedCandidate } from "@/lib/marketplace/recruiter"

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
  const user=await getViewer(),{id}=await params
  if(!user||!uuid(id)||!await canReadCandidate(user.id,id))return new Response(null,{status:404})
  const candidate=await consentedCandidate(id)
  if(!candidate)return new Response(null,{status:404})
  const result=await onboardingDb().storage.from("marketplace-onboarding").download(candidate.resume)
  if(!result.data)return new Response(null,{status:404})
  return new Response(result.data,{headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="resume.pdf"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}})
}
