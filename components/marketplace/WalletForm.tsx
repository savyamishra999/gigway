"use client"
import { useRouter } from "next/navigation"
import { useState } from "react"

export default function WalletForm({ endpoint, children, label }: { endpoint:string; children:React.ReactNode; label:string }) {
  const router=useRouter()
  const [message,setMessage]=useState("")
  const [busy,setBusy]=useState(false)
  return <form className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm" onSubmit={async event=>{
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    setBusy(true)
    setMessage("")
    try {
      const response=await fetch(endpoint,{method:"POST",body:form,signal:AbortSignal.timeout(20000)})
      const result=await response.json()
      if (!response.ok) throw new Error(result.error || "Could not save.")
      setMessage(result.message || "Saved.")
      if (endpoint === "/api/marketplace/wallet") window.dispatchEvent(new Event("gigway-wallet-updated"))
      router.refresh()
    } catch(error) { setMessage(error instanceof Error ? error.message : "Could not save.") }
    finally { setBusy(false) }
  }}>
    <fieldset disabled={busy} className="min-w-0 space-y-3">{children}</fieldset>
    <button disabled={busy} className="min-h-11 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50">{busy?"Saving…":label}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
