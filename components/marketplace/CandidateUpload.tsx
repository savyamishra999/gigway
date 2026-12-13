"use client"
import { useRouter } from "next/navigation"
import { useState } from "react"

export default function CandidateUpload({ jobs }: { jobs: { id: string; title: string }[] }) {
  const [count, setCount] = useState(1)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const router = useRouter()
  if (!jobs.length) return null
  return <form className="space-y-3 rounded-xl border bg-white p-4" onSubmit={async event => {
    event.preventDefault()
    const target = event.currentTarget
    const form = new FormData(target)
    setBusy(true)
    try {
      const response = await fetch("/api/marketplace/candidates", { method: "POST", body: form, signal: AbortSignal.timeout(45000) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      setMessage(result.count + " candidates saved privately.")
      target.reset()
      setCount(1)
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Upload failed.")
    } finally { setBusy(false) }
  }}>
    <h2 className="text-xl font-bold">Upload candidate CVs</h2>
    <fieldset disabled={busy} className="space-y-3">
      <label className="block">Vacancy <select required name="job" className="block w-full rounded-lg border p-2">{jobs.map(job => <option key={job.id} value={job.id}>{job.title}</option>)}</select></label>
      {Array.from({ length: count }, (_, index) => <fieldset key={index} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
        <legend>Candidate {index + 1}</legend>
        <input name="name" aria-label="Candidate name" placeholder="Name" maxLength={100} required className="min-w-0 rounded-lg border p-2" />
        <input name="phone" aria-label="Candidate phone" placeholder="10-digit phone" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required className="min-w-0 rounded-lg border p-2" />
        <input name="city" aria-label="Candidate city" placeholder="City" maxLength={100} required className="min-w-0 rounded-lg border p-2" />
        <input name="cv" aria-label="Candidate PDF" type="file" accept="application/pdf,.pdf" required className="min-w-0" />
      </fieldset>)}
      <div className="flex gap-3">
        <button type="button" disabled={count >= 5} onClick={() => setCount(count + 1)}>+ Add candidate</button>
        {count > 1 && <button type="button" onClick={() => setCount(count - 1)}>Remove last</button>}
      </div>
      <label className="flex items-start gap-2"><input name="consent" value="yes" type="checkbox" required />Each candidate agreed to share their CV for this vacancy.</label>
      <button className="rounded-lg bg-brand-indigo px-4 py-2 font-bold text-white">{busy ? "Uploading…" : "Upload PDFs"}</button>
    </fieldset>
    {message && <p role="status">{message}</p>}
  </form>
}
