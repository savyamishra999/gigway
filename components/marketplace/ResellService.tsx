"use client"

import { useRef, useState } from "react"
import { Copy, ImagePlus, X } from "lucide-react"
import { copyButton, posterButton, ReferralShare, renderReferralPoster } from "./ReferralShare"

export default function ResellService({ listing, partner, talent }: { listing: { id: string; title: string; description: string | null; price: number }; partner: string; talent?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [margin, setMargin] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [offer, setOffer] = useState<{ url: string; poster: File | null } | null>(null)
  const format = (price: number) => "₹" + Number(price).toLocaleString("en-IN")
  const open = () => ref.current?.showModal()

  return <div className="flex flex-wrap gap-2">
    <button type="button" className={posterButton} onClick={open}><ImagePlus className="size-4" /> WhatsApp Poster</button>
    <button type="button" className={copyButton} onClick={async () => {
      if (!offer) { open(); return }
      try { await navigator.clipboard.writeText(offer.url); setError("Link copied.") }
      catch { open() }
    }}><Copy className="size-4" /> Copy Link</button>
    {error === "Link copied." && <span role="status" className="self-center text-xs text-slate-600">{error}</span>}
    <dialog ref={ref} aria-label="Create partner offer" className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-slate-900 shadow-xl backdrop:bg-slate-950/60 sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg sm:rounded-3xl">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div><h2 className="break-words text-xl font-bold">{listing.title}</h2><p className="mt-1 text-sm text-slate-600">Set your margin to create a checkout link and poster.</p></div>
        <button type="button" onClick={() => ref.current?.close()} className="grid size-10 shrink-0 place-items-center rounded-full bg-slate-100" aria-label="Close partner offer"><X className="size-5" /></button>
      </div>
      <form className="space-y-3" onSubmit={async event => {
        event.preventDefault()
        setBusy(true)
        setError("")
        try {
          const response = await fetch("/api/marketplace/partner-links", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: listing.id, margin, talent }), signal: AbortSignal.timeout(15000),
          })
          const data = await response.json()
          if (!response.ok) throw new Error(data.error)
          const url = new URL(data.url, window.location.origin).href
          setOffer({ url, poster: null })
          setOffer({ url, poster: await renderReferralPoster(listing.title, listing.description || "Freelance service", format(data.price) + " · Shared by " + partner) })
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : "Could not create an offer.")
        } finally { setBusy(false) }
      }}>
        <label className="block text-sm font-semibold">Custom margin (₹)
          <input className="mt-1 block w-full rounded-xl border border-slate-200 p-3" type="number" min="0" max="1000000" step="1" value={margin}
            onChange={event => { setMargin(Number(event.target.value)); setOffer(null) }} disabled={busy} />
        </label>
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{format(listing.price)} base + {format(margin)} margin = <b>{format(Number(listing.price) + margin)}</b></p>
        <button className={posterButton} disabled={busy}>{busy ? "Creating…" : "Generate share link"}</button>
      </form>
      {error && <p role="status" className="mt-2 text-sm text-slate-700">{error}</p>}
      {offer && <div className="mt-4 space-y-3">
        <ReferralShare url={offer.url} title={listing.title} poster={offer.poster} />
        <a className="text-sm font-bold text-indigo-700 underline" href={offer.url}>{talent ? "Open masked portfolio" : "Open checkout link"}</a>
      </div>}
    </dialog>
  </div>
}
