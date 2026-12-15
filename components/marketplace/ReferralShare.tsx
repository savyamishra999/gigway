"use client"

import { useState } from "react"
import { Check, Copy, Download, MessageCircle, Share2 } from "lucide-react"

export const posterButton = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
export const copyButton = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:border-indigo-300 disabled:opacity-50"

export async function renderReferralPoster(title: string, detail: string, footer: string) {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 1080
  const context = canvas.getContext("2d")
  if (!context) return null
  const gradient = context.createLinearGradient(0, 0, 1080, 1080)
  gradient.addColorStop(0, "#4338ca")
  gradient.addColorStop(1, "#0f172a")
  context.fillStyle = gradient
  context.fillRect(0, 0, 1080, 1080)
  const lines = (text: string, y: number, size: number, maxLines: number, weight = "600") => {
    context.font = `${weight} ${size}px sans-serif`
    let line = ""
    for (const word of text.split(/\s+/)) {
      const next = line ? line + " " + word : word
      if (line && context.measureText(next).width > 900) {
        context.fillText(line, 90, y, 900)
        y += size * 1.3
        if (--maxLines === 0) return
        line = word
      } else line = next
    }
    context.fillText(line, 90, y, 900)
  }
  context.fillStyle = "#c7d2fe"
  lines("GigWay", 145, 52, 1, "800")
  context.fillStyle = "#ffffff"
  lines(title, 318, 67, 3, "800")
  lines(detail, 650, 42, 3)
  context.fillStyle = "#c7d2fe"
  lines(footer, 930, 40, 2)
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"))
  return blob ? new File([blob], "gigway-poster.png", { type: "image/png" }) : null
}

export function CopyShareLink({ href }: { href: string }) {
  const [status, setStatus] = useState("")
  return <span className="inline-flex min-w-0 flex-col">
    <button type="button" className={copyButton} onClick={async () => {
      try {
        await navigator.clipboard.writeText(new URL(href, window.location.origin).href)
        setStatus("Link copied")
      } catch { setStatus("Open the link to copy its address.") }
    }}>{status === "Link copied" ? <Check className="size-4" /> : <Copy className="size-4" />} Copy Link</button>
    {status && <span className="mt-1 text-xs text-slate-600" role="status">{status}</span>}
  </span>
}

export function ReferralShare({ url, title, poster }: { url: string; title: string; poster: File | null }) {
  const [error, setError] = useState("")
  return <div className="flex flex-wrap items-start gap-2">
    <CopyShareLink href={url} />
    <a href={"https://wa.me/?text=" + encodeURIComponent(title + " " + url)} target="_blank" rel="noreferrer" className={secondaryWhatsApp}>
      <MessageCircle className="size-4" aria-hidden="true" /> WhatsApp link
    </a>
    {poster && <button type="button" className={copyButton} onClick={() => {
      const href = URL.createObjectURL(poster)
      const anchor = document.createElement("a")
      anchor.href = href
      anchor.download = poster.name
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(href), 30000)
    }}><Download className="size-4" aria-hidden="true" /> Poster</button>}
    {poster && navigator.canShare?.({ files: [poster] }) && <button type="button" className={copyButton} onClick={async () => {
      try { await navigator.share({ files: [poster], title, text: url }) }
      catch (failure) { if (!(failure instanceof DOMException && failure.name === "AbortError")) setError("Download the poster and attach it in WhatsApp.") }
    }}><Share2 className="size-4" aria-hidden="true" /> Share image</button>}
    {error && <p role="status" className="basis-full text-sm text-slate-600">{error}</p>}
  </div>
}

const secondaryWhatsApp = "inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
