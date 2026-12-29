"use client"
import { useState } from "react"
import { loadCheckout } from "@/components/utility/UtilityCheckout"

export default function PaidBooking({ service, slug, enabled, returnTo }: { service:string; slug?:string; enabled:boolean; returnTo?:string }) {
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState("")
  const [pendingOrder,setPendingOrder]=useState("")
  if (!enabled) return null
  const post = async (body:Record<string,unknown>) => {
    const response=await fetch("/api/marketplace/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})
    const result=await response.json()
    if (!response.ok) throw new Error(result.error)
    return result
  }
  return <form className="space-y-3 rounded-xl border p-4" onSubmit={async event=>{
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    setBusy(true)
    setMessage("")
    try {
      await loadCheckout()
      const order=await post({operation:"create",service,slug,name:form.get("name"),phone:form.get("phone"),email:form.get("email")})
      const checkout=new window.Razorpay({
        key:order.key, amount:order.amount, currency:"INR", order_id:order.order, name:"GigWay",
        handler:async (payment:Record<string,string>)=>{
          try {
            const result=await post({operation:"verify",id:order.id,...payment})
            if (result.state!=="paid") throw new Error("Payment was refunded.")
            window.location.assign(returnTo ?? "/orders/"+order.id)
          } catch {
            setPendingOrder(order.id)
            setMessage("Payment confirmation is pending. Do not pay again.")
          }
          finally { setBusy(false) }
        },
        modal:{ondismiss:()=>setBusy(false)},
      })
      setMessage("")
      checkout.open()
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Could not open checkout.")
      setBusy(false)
    }
  }}>
    <h2 className="text-lg font-bold">Pay for this service</h2>
    <label className="block">Name<input name="name" required maxLength={100} autoComplete="name" className="block w-full rounded-lg border p-2"/></label>
    <label className="block">Mobile number<input name="phone" required pattern="[0-9]{10}" inputMode="numeric" maxLength={10} autoComplete="tel-national" className="block w-full rounded-lg border p-2"/></label>
    <label className="block">Email<input name="email" required type="email" maxLength={254} autoComplete="email" className="block w-full rounded-lg border p-2"/></label>
    <button disabled={busy || !!pendingOrder} className="rounded-lg bg-brand-indigo px-4 py-2 font-bold text-white">Continue to Razorpay</button>
    <p className="text-sm leading-5 text-brand-slate">This payment books the service shown above. The seller’s earnings are released after delivery approval.</p>
    {message && <p role="status">{message}</p>}
    {pendingOrder && <a className="underline" href={"/orders/"+pendingOrder}>Check order</a>}
  </form>
}
