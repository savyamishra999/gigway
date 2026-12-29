"use client"

import { useEffect, useId, useState } from "react"

export function MarkApplicantsViewed({ kind, listing, ids }: { kind: "job" | "project"; listing: string; ids: string[] }) {
  const identity = ids.join(",")
  useEffect(() => {
    const visible = () => {
      if (document.visibilityState !== "visible" || !identity) return
      void fetch("/api/marketplace/application-view", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, listing, ids: identity.split(",") }), keepalive: true,
      }).catch(() => {})
    }
    visible()
    document.addEventListener("visibilitychange", visible)
    return () => document.removeEventListener("visibilitychange", visible)
  }, [kind, listing, identity])
  return null
}

export function ApplicantContact({ id }: { id: string }) {
  const descriptionId = useId()
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [phone, setPhone] = useState("")
  if (phone) return <a href={"tel:" + phone} className="text-sm font-bold text-indigo-700">{phone}</a>
  return <div>
    <button type="button" aria-describedby={descriptionId} disabled={busy} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold" onClick={async () => {
      setBusy(true)
      try {
        const response = await fetch("/api/marketplace/applicant-contact", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ application: id }),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error)
        setPhone(result.mobile)
        setMessage("")
      } catch (error) { setMessage(error instanceof Error ? error.message : "Contact unavailable.") }
      finally { setBusy(false) }
    }}>{busy ? "Unlocking..." : "Unlock phone"}</button>
    <p id={descriptionId} className="mt-1 text-sm text-slate-600">Reveal this applicant’s phone number. Your first three applicant unlocks are free, then each new unlock uses one credit.</p>
    {message && <p role="status" className="mt-1 text-sm text-slate-600">{message}</p>}
  </div>
}
