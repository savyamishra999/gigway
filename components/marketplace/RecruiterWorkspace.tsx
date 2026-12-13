import Link from "next/link"
import { onboardingDb } from "@/lib/onboarding/server"
import { jobCategories } from "@/lib/onboarding/roles"
import { verifiedConsultant } from "@/lib/marketplace/recruiter"
import PurchaseButton from "./PurchaseButton"
import WalletForm from "./WalletForm"

export default async function RecruiterWorkspace({id,consultant}:{id:string;consultant:boolean}){
  const db=onboardingDb()
  const {data}=await db.from("profiles").select("city,receive_cv_blasts,role_metadata,allow_recruiter_unlock,cv_blast_active,cv_blast_expires_at").eq("id",id).single()
  if(!data)return null
  const enabled=["test","live"].includes(process.env.MARKETPLACE_PAYMENTS_MODE??"")
  if(!consultant)return <section className="space-y-3 rounded-xl border p-4">
    <h2 className="text-xl font-bold">CV Blast</h2>
    {data.cv_blast_active&&Date.parse(data.cv_blast_expires_at??"")>Date.now() ? <p>Sent to opted-in recruiters in your matching city and job category.</p> :
      <PurchaseButton product="cv_blast" enabled={enabled}/>}
    {data.allow_recruiter_unlock && <WalletForm endpoint="/api/marketplace/consent" label="Stop sharing my CV">
      <input type="hidden" name="operation" value="stop-sharing"/>
    </WalletForm>}
  </section>
  const verified=await verifiedConsultant(id)
  const category=data.role_metadata?.consultant?.blast_category
  const inbox=verified&&data.receive_cv_blasts&&category&&data.city ? await db.from("profiles").select("id,full_name,tagline")
    .eq("allow_recruiter_unlock",true).eq("is_banned",false).eq("cv_blast_active",true).gt("cv_blast_expires_at",new Date().toISOString())
    .eq("role_metadata->job_seeker->>city",data.city).eq("role_metadata->job_seeker->>category",category).limit(50) : null
  return <section className="space-y-3 rounded-xl border p-4">
    <h2 className="text-xl font-bold">CV Blast inbox</h2>
    {!verified ? <Link href="/tools/verification" className="underline">Activate a reviewed professional badge to receive CV alerts</Link> : <WalletForm endpoint="/api/marketplace/consent" label="Save CV Blast preference">
      <input type="hidden" name="operation" value="receive"/>
      <label className="block"><input type="checkbox" name="enabled" value="yes" defaultChecked={data.receive_cv_blasts}/> Receive matching CV alerts</label>
      <label>Job category <select name="category" defaultValue={category??""} className="rounded-lg border p-2">
        <option value="">Choose category</option>{jobCategories.map(option=><option key={option}>{option}</option>)}
      </select></label>
    </WalletForm>}
    {inbox?.data?.map(candidate=><Link key={candidate.id} href={"/dashboard/consultant/talent/"+candidate.id} className="block rounded-lg border p-3">
      <b>{candidate.full_name}</b><p>{candidate.tagline}</p>
    </Link>)}
  </section>
}
