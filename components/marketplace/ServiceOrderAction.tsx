"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"

export default function ServiceOrderAction({ label, action, id, service, slug }: { label: string; action: string; id?: string; service?: string; slug?: string }) {
  const router = useRouter()
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [notes, setNotes] = useState("")
  return <form className="mt-2 space-y-2" onSubmit={async event => {
    event.preventDefault()
    setBusy(true)
    try {
      const response = await fetch("/api/marketplace/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id, service, slug, deliverable: notes }), signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) throw new Error((await response.json()).error)
      setMessage(action === "request" ? "Booking request sent. No payment was collected." : "Order updated.")
      setSent(true)
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update order.")
    } finally { setBusy(false) }
  }}>
    {action === "delivered" && <label className="block">Deliverable or delivery notes<textarea className="block w-full rounded-lg border p-2" value={notes} onChange={event => setNotes(event.target.value)} required maxLength={4000} /></label>}
    <button className="rounded-lg bg-brand-indigo px-3 py-2 text-sm font-bold text-white disabled:opacity-60" disabled={busy || sent}>{label}</button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>
}
