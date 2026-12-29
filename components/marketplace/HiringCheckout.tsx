"use client"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { loadCheckout } from "@/components/utility/UtilityCheckout"

export default function HiringCheckout({ application, amount }: { application:string; amount:number }) {
  const router=useRouter()
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("")
  async function post(body:Record<string,unknown>){
    const response=await fetch("/api/marketplace/hiring",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)})
    const result=await response.json()
    if(!response.ok)throw new Error(result.error)
    return result
  }
  const paid=()=>{setMessage("Hiring fee paid.");router.refresh()}
  return <div className="mt-3 space-y-2">
    <button disabled={busy} className="max-w-full rounded-lg bg-brand-indigo px-4 py-2 font-bold text-white disabled:opacity-50" onClick={async()=>{
      setBusy(true);setMessage("")
      try {
        await loadCheckout()
        const order=await post({operation:"create",application})
        if(order.state==="paid"){paid();setBusy(false);return}
        if(order.state)throw new Error("This payment was refunded.")
        const checkout=new window.Razorpay({
          key:order.key,amount:order.amount,currency:"INR",order_id:order.order,name:"GigWay",description:"Hiring referral fee",
          handler:async(payment:Record<string,string>)=>{
            try{
              const result=await post({operation:"verify",id:order.id,...payment})
              if(result.state==="paid")paid()
              else setMessage("This payment was refunded.")
            }catch{setMessage("Confirmation pending. Use the same button to check before paying again.")}
            finally{setBusy(false)}
          },modal:{ondismiss:()=>setBusy(false)},
        })
        checkout.open()
      }catch(error){setMessage(error instanceof Error?error.message:"Checkout unavailable.");setBusy(false)}
    }}>{busy?"Checking payment…":"Pay hiring fee · ₹"+amount.toLocaleString("en-IN")}</button>
    <p className="text-sm leading-5 text-brand-slate">This is the referral fee for a candidate who has joined. GigWay keeps 25% and the referrer earns 75%.</p>
    {message&&<p role="status">{message}</p>}
  </div>
}
