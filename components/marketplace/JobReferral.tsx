"use client"

import { useState } from "react"
import { Copy, ImagePlus } from "lucide-react"
import { copyButton, posterButton, ReferralShare, renderReferralPoster } from "./ReferralShare"

export default function JobReferral({ id, title, detail = "Explore this opportunity on GigWay" }: { id: string; title: string; detail?: string }) {
  const [url, setUrl] = useState("")
  const [poster, setPoster] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")

  async function createShare(copy: boolean) {
    setBusy(true)
    setMessage("")
    try {
      let link = url
      if (!link) {
        const response = await fetch("/api/marketplace/partner-links", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "job", id }), signal: AbortSignal.timeout(15000),
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        link = new URL(data.url, window.location.origin).href
        setUrl(link)
      }
      if (copy) {
        try { await navigator.clipboard.writeText(link); setMessage("Link copied.") }
        catch { setMessage("Your link is ready. Open it or select Copy Link again.") }
      } else if (!poster) {
        setPoster(await renderReferralPoster(title, detail, "Apply through the GigWay referral link"))
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not create your referral.") }
    finally { setBusy(false) }
  }

  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      {!poster && <button type="button" className={posterButton} disabled={busy} onClick={() => createShare(false)}><ImagePlus className="size-4" /> {busy ? "Preparing…" : "WhatsApp Poster"}</button>}
      {!url && <button type="button" className={copyButton} disabled={busy} onClick={() => createShare(true)}><Copy className="size-4" /> Copy Link</button>}
    </div>
    {url && <><ReferralShare url={url} title={title} poster={poster} /><a href={url} className="text-sm font-semibold text-indigo-700 underline">Open referral</a></>}
    {message && <p className="text-sm text-slate-600" role="status">{message}</p>}
  </div>
}
