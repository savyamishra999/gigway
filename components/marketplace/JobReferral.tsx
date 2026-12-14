"use client"
import { useState } from "react"

export default function JobReferral({id,title}:{id:string;title:string}) {
  const [url,setUrl]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("")
  return <div className="mt-2 space-y-2">
    <button disabled={busy} className="rounded-lg border px-3 py-2 font-semibold" onClick={async()=>{
      setBusy(true);setError("")
      try {
        const response=await fetch("/api/marketplace/partner-links",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"job",id})})
        const data=await response.json()
        if(!response.ok)throw new Error(data.error)
        setUrl(new URL(data.url,window.location.origin).href)
      }catch(failure){setError(failure instanceof Error?failure.message:"Could not create a link.")}
      finally{setBusy(false)}
    }}>Create job referral link</button>
    {url&&<div className="flex flex-wrap gap-3"><a href={url} className="underline">Open link</a><a href={"https://wa.me/?text="+encodeURIComponent(title+" "+url)} className="underline" target="_blank" rel="noreferrer">Share on WhatsApp</a></div>}
    {error&&<p role="alert">{error}</p>}
  </div>
}
