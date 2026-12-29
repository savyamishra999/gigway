"use client"

import { useState } from "react"
import IndiaLocationSelect from "@/components/marketplace/IndiaLocationSelect"
import type { IndiaLocation } from "@/lib/marketplace/india-location"

export default function ProfileContactEditor({ mobile, location }: { mobile: string; location: IndiaLocation | null }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  return <form className="space-y-3 rounded-xl bg-white p-4 text-slate-900" onSubmit={async event => {
    event.preventDefault()
    if (busy) return
    const body = new FormData(event.currentTarget)
    body.set("operation", "location")
    setBusy(true)
    setMessage("")
    try {
      const result = await fetch("/api/onboarding", { method: "POST", body })
      const data = await result.json()
      setMessage(result.ok ? "Contact details saved." : data.error || "Could not save contact details.")
    } catch { setMessage("Could not save contact details. Try again.") }
    finally { setBusy(false) }
  }}>
    <h2 className="font-bold">Mobile and district</h2>
    <label className="block text-sm font-semibold">Private mobile number
      <input className="mt-1 block w-full rounded-lg border p-2" name="mobile_number" type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[0-9]{10}" maxLength={10} required defaultValue={mobile} />
    </label>
    <IndiaLocationSelect initial={location} />
    <button disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white">{busy ? "Saving..." : "Save contact details"}</button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>
}
