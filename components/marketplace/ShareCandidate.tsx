"use client"

import { useState } from "react"

export default function ShareCandidate({ candidate }: { candidate: string }) {
  const [url, setUrl] = useState("")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  async function createLink() {
    setBusy(true)
    setMessage("")
    try {
      const response = await fetch("/api/marketplace/candidate-pitches", {
        method: "POST", body: new URLSearchParams({ operation: "share", candidate }), signal: AbortSignal.timeout(15000),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      setUrl(new URL(result.url, window.location.origin).href)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create your pitch link.")
    } finally { setBusy(false) }
  }

  return <div className="space-y-2">
    {!url ? <button type="button" disabled={busy} onClick={createLink}
      className="min-h-11 rounded-lg bg-brand-indigo px-4 font-bold text-white disabled:opacity-50">{busy ? "Creating link…" : "Share with Employer"}</button>
      : <div className="flex flex-wrap gap-3">
        <button type="button" className="font-semibold text-brand-indigo underline" onClick={async () => {
          try { await navigator.clipboard.writeText(url); setMessage("Link copied.") }
          catch { setMessage("Open the pitch to copy its address.") }
        }}>Copy link</button>
        <a href={"https://wa.me/?text=" + encodeURIComponent("View this candidate on GigWay: " + url)} target="_blank" rel="noreferrer" className="font-semibold text-brand-indigo underline">Share on WhatsApp</a>
        <a href={url} className="font-semibold text-brand-indigo underline">Open pitch</a>
      </div>}
    {message && <p role="status">{message}</p>}
  </div>
}
