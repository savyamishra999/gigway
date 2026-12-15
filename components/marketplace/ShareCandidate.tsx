"use client"

import { useState } from "react"
import { Copy, ImagePlus } from "lucide-react"
import { copyButton, posterButton, ReferralShare, renderReferralPoster } from "./ReferralShare"

export default function ShareCandidate({ candidate, kind }: { candidate: string; kind: "job" | "intern" }) {
  const [url, setUrl] = useState("")
  const [poster, setPoster] = useState<File | null>(null)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  async function share(copy: boolean) {
    setBusy(true)
    setMessage("")
    try {
      let link = url
      if (!link) {
        const response = await fetch("/api/marketplace/candidate-pitches", {
          method: "POST", body: new URLSearchParams({ operation: "share", candidate, kind }), signal: AbortSignal.timeout(15000),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error)
        link = new URL(result.url, window.location.origin).href
        setUrl(link)
      }
      if (copy) {
        try { await navigator.clipboard.writeText(link); setMessage("Link copied.") }
        catch { setMessage("Open the pitch to copy its address.") }
      } else {
        setPoster(await renderReferralPoster("Candidate referral", "View this masked candidate profile on GigWay.", "Sign in as an employer to request an interview"))
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not create your pitch link.") }
    finally { setBusy(false) }
  }

  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      {!poster && <button type="button" disabled={busy} onClick={() => share(false)} className={posterButton}><ImagePlus className="size-4" aria-hidden="true" />{busy ? "Preparing…" : "WhatsApp Poster"}</button>}
      {!url && <button type="button" disabled={busy} onClick={() => share(true)} className={copyButton}><Copy className="size-4" aria-hidden="true" />Copy Link</button>}
    </div>
    {url && <><ReferralShare url={url} title="View this candidate on GigWay:" poster={poster} />
      <a href={url} className="text-sm font-semibold text-indigo-700 underline">Open pitch</a></>}
    {message && <p className="text-sm text-slate-600" role="status">{message}</p>}
  </div>
}
