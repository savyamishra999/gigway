"use client"
import { useRouter } from "next/navigation"
import { useState } from "react"

export default function UnlockContact({ candidate }: { candidate: string }) {
  const router = useRouter()
  const [mobile, setMobile] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  if (mobile) return <div className="flex flex-wrap gap-3 text-sm font-semibold text-indigo-700">
    <a href={"tel:+91" + mobile}>{mobile}</a>
    <a href={"https://wa.me/91" + mobile} target="_blank" rel="noopener noreferrer">WhatsApp</a>
  </div>
  return <div>
    <button type="button" disabled={busy} className="min-h-11 rounded-lg bg-indigo-700 px-4 text-sm font-bold text-white disabled:opacity-60"
      onClick={async () => {
        setBusy(true)
        setError("")
        try {
          const response = await fetch("/api/marketplace/unlock-contact", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidate }),
          })
          const result = await response.json()
          if (!response.ok) throw new Error(result.error)
          setMobile(result.mobile)
          router.refresh()
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Could not unlock this contact.")
        } finally {
          setBusy(false)
        }
      }}>{busy ? "Unlocking..." : "Unlock contact"}</button>
    <p className="mt-1 text-sm text-brand-slate">Uses one credit to reveal this candidate’s phone number if they’ve agreed to share it.</p>
    {error && <p role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
  </div>
}
