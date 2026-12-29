"use client"
import { useRouter } from "next/navigation"
import { useId, useState } from "react"
import { loadCheckout } from "@/components/utility/UtilityCheckout"

const labels = {
  extra_apply_5: "Unlock 5 Extra Applies — ₹149",
  project_lead: "Unlock project lead",
  credits_10: "10 unlocks (INR 199)",
  credits_35: "35 unlocks (INR 499)",
  credits_100: "100 unlocks (INR 999)",
  featured_job: "Feature listing (INR 299 / 15 days)",
  talent_boost: "Talent Boost (INR 99 / 30 days)", boost:"Boost service · ₹149 / 30 days", cv_blast:"CV & Internship Blast · ₹99", contact:"Unlock contact and CV · ₹20", unlimited:"Unlimited unlocks · ₹499 / 30 days" }
type Product = keyof typeof labels
const descriptions: Record<Product, string> = {
  talent_boost: "Give your profile priority in eligible employer talent results for 30 days. Employers decide who they contact.",
  boost: "Give this service priority in eligible GigWay service listings for 30 days. Customers decide what they book.",
  featured_job: "Get 15 days of Featured Listing access for this opening. If your draft needs payment to publish, confirmed payment publishes it too.",
  credits_10: "Add 10 contact unlocks, valid for 30 days. Use them to reveal phone numbers candidates have agreed to share.",
  credits_35: "Add 35 contact unlocks, valid for 30 days. Use them to reveal phone numbers candidates have agreed to share.",
  credits_100: "Add 100 contact unlocks, valid for 30 days. Use them to reveal phone numbers candidates have agreed to share.",
  extra_apply_5: "Add 5 applications shared across jobs and projects. These credits never expire.",
  project_lead: "Pay once to see the phone number this project client agreed to share. The fee is ₹49 below a ₹10,000 budget and ₹99 from ₹10,000.",
  cv_blast: "With your permission, share your saved resume and contact details with eligible verified recruiters who opted into matching alerts.",
  contact: "Get access to this candidate’s contact details and saved CV when they have agreed to share them.",
  unlimited: "Get 30 days of contact and CV unlocks for eligible candidates who have agreed to share those details.",
}
export default function PurchaseButton({product,target,enabled,label}:{product:Product;target?:string;enabled:boolean;label?:string}){
  const router=useRouter()
  const descriptionId = useId()
  const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("")
  if(!enabled)return null
  async function send(body:Record<string,unknown>){
    const response=await fetch("/api/marketplace/purchases",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})
    const result=await response.json()
    if(!response.ok)throw new Error(result.error)
    return result
  }
  return <div className="space-y-2">
    {product==="cv_blast"&&<label className="flex items-start gap-2 text-sm">
      <input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/>
      I consent to sharing my resume and contact details with eligible verified recruiters who opted into matching job and internship alerts on GigWay.
    </label>}
    <button aria-describedby={descriptionId} disabled={busy||(product==="cv_blast"&&!consent)} className="rounded-lg bg-brand-indigo px-4 py-2 font-bold text-white disabled:opacity-50" onClick={async()=>{
      setBusy(true)
      setMessage("")
      try{
        const order=await send({operation:"create",product,target,consent})
        if (product === "project_lead" && order.url) { window.location.assign(order.url); return }
        await loadCheckout()
        const checkout=new window.Razorpay({
          key:order.key,amount:order.amount,currency:"INR",order_id:order.order,name:"GigWay",description:label ?? labels[product],
          handler:async(payment:Record<string,string>)=>{
            try{
              const result=await send({operation:"verify",id:order.id,...payment})
              if(result.state!=="paid")throw new Error("Payment is not confirmed.")
              setMessage("Payment confirmed.")
              router.refresh()
            }catch{setMessage("Payment confirmation is pending. Please do not pay again.")}
            finally{setBusy(false)}
          },modal:{ondismiss:()=>setBusy(false)},
        })
        checkout.open()
      }catch(error){setMessage(error instanceof Error?error.message:"Checkout unavailable.");setBusy(false)}
    }}>{label ?? labels[product]}</button>
    <p id={descriptionId} className="max-w-prose text-sm leading-5 text-brand-slate">{descriptions[product]}</p>
    {message&&<p role="status">{message}</p>}
  </div>
}
