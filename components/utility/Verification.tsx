"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import UtilityCheckout from "./UtilityCheckout"

type VerificationState = {
  request: { status: string; reason?: string; organization_id?: string | null } | null
  access: { expires_at: string } | null
  kind: "company" | "talent" | "legacy"
  amount: number
  prepaid: boolean
  paid: boolean
  companies: { organization_id: string; organizations?: { name: string } | { name: string }[] }[]
}

export default function Verification({ mode }: { mode: string }) {
  const [state, setState] = useState<VerificationState | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function load() {
    const response = await fetch("/api/utility/verification")
    const data = await response.json()
    if (!response.ok) throw new Error(data.error)
    setState(data)
  }

  useEffect(() => { void load().catch(error => setError(error.message)) }, [])
  const company = state?.kind === "company"
  const types = company ? ["GST", "Udyam", "Visiting card", "Shop photo"] : ["Redacted professional ID", "Redacted identity proof"]
  return <section className="space-y-4">
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {!state ? !error && <p role="status">Loading verification…</p>
      : state.access ? <p className="rounded-xl bg-emerald-50 p-4 text-emerald-900">Your badge is active until {new Date(state.access.expires_at).toLocaleDateString("en-IN")}.</p>
      : state.request?.status === "approved" ? <div className="space-y-3 rounded-xl bg-white p-4">
        <h2 className="font-bold">Approved for a Blue Tick</h2>
        <p className="text-sm">Pay to activate your badge for 365 days.</p>
        <UtilityCheckout product="professional_verified" amount={state.amount} mode={mode} onPaid={load} />
      </div>
      : state.request?.status === "pending" ? state.prepaid && !state.paid
        ? <div className="space-y-3 rounded-xl border bg-white p-4">
          <h2 className="font-bold">Proof submitted</h2>
          <p className="text-sm">Pay ₹{state.amount / 100} to send your proof for admin review. Your 365-day badge starts after approval.</p>
          <UtilityCheckout product="professional_verified" amount={state.amount} mode={mode} onPaid={load} />
        </div>
        : <p>Your proof is under review.</p>
      : company && !state.companies.length ? <Link className="font-semibold text-indigo-700 underline" href="/organizations/new">Create your Company Page first</Link>
      : <form className="space-y-4 rounded-xl border bg-white p-4" onSubmit={async event => {
        event.preventDefault()
        if (busy) return
        const body = new FormData(event.currentTarget)
        setBusy(true)
        setError("")
        try {
          const response = await fetch("/api/utility/verification", { method: "POST", body })
          const data = await response.json()
          if (!response.ok) throw new Error(data.error)
          await load()
        } catch (error) {
          setError(error instanceof Error ? error.message : "Could not submit proof.")
        } finally { setBusy(false) }
      }}>
        <p className="text-sm">{state.paid ? "Upload a replacement proof. Your confirmed payment will be reused." : `₹${state.amount / 100} for 365 days. Pay after submitting proof.`}</p>
        {state.request?.reason && <p className="text-sm text-amber-900">{state.request.reason}</p>}
        {company && !state.request?.organization_id && <label className="block">Company Page
          <select name="organization" required className="mt-1 block w-full rounded-lg border bg-white p-2">
            {state.companies.map(({ organization_id, organizations }) => <option key={organization_id} value={organization_id}>
              {(Array.isArray(organizations) ? organizations[0]?.name : organizations?.name) ?? "Company Page"}
            </option>)}
          </select>
        </label>}
        <label className="block">Proof type
          <select name="type" required className="mt-1 block w-full rounded-lg border bg-white p-2">
            {types.map(type => <option key={type}>{type}</option>)}
          </select>
        </label>
        <label className="block">Document (PDF, JPEG or PNG, up to 3 MB)
          <input type="file" name="proof" required accept="application/pdf,image/jpeg,image/png" className="mt-1 block w-full" />
        </label>
        <p className="text-sm text-slate-600">Your document is private and used only for verification.{!company && " Cover ID numbers and unrelated details before uploading."}</p>
        <button className="min-h-11 rounded-lg bg-indigo-700 px-4 font-semibold text-white" disabled={busy}>{busy ? "Submitting…" : state.request?.status === "rejected" ? "Resubmit proof" : "Submit proof"}</button>
      </form>}
  </section>
}
