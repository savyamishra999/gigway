"use client"
import { useRef, useState } from "react"

export default function ResellService({ listing, partner }: { listing: { id: string; title: string; description: string | null; price: number }; partner: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [margin, setMargin] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [offer, setOffer] = useState<{ url: string; price: number } | null>(null)
  const format = (price: number) => "₹" + Number(price).toLocaleString("en-IN")
  function downloadPoster() {
    if (!offer) return
    const canvas = document.createElement("canvas")
    canvas.width = 1080
    canvas.height = 1080
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.fillStyle = "#171642"
    ctx.fillRect(0, 0, 1080, 1080)
    ctx.fillStyle = "#fff"
    const write = (value: string, y: number, font: string, lines: number, height: number) => {
      ctx.font = font
      let line = ""
      for (const word of value.split(/\s+/)) {
        if (line && ctx.measureText(line + " " + word).width > 920) {
          ctx.fillText(line, 80, y, 920)
          y += height
          if (--lines === 0) return
          line = ""
        }
        line += (line ? " " : "") + word
      }
      if (line) ctx.fillText(line, 80, y, 920)
    }
    write("GigWay · Partner offer", 130, "bold 42px sans-serif", 1, 44)
    write(listing.title, 250, "bold 62px sans-serif", 3, 72)
    write(listing.description || "Freelance service", 510, "38px sans-serif", 3, 48)
    write(format(offer.price), 775, "bold 96px sans-serif", 1, 100)
    write("Shared by " + partner, 905, "36px sans-serif", 2, 44)
    const link = document.createElement("a")
    link.href = canvas.toDataURL("image/png")
    link.download = "gigway-partner-offer.png"
    link.click()
  }
  return <>
    <button className="rounded-lg bg-brand-indigo px-4 py-2 font-bold text-white" onClick={() => ref.current?.showModal()}>Resell & Earn</button>
    <dialog ref={ref} aria-label="Create partner offer" className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl bg-white p-5 text-brand-midnight backdrop:bg-black/50">
      <h2 className="mb-3 text-xl font-bold">{listing.title}</h2>
      <form className="space-y-3" onSubmit={async event => {
        event.preventDefault()
        setBusy(true)
        setError("")
        try {
          const response = await fetch("/api/marketplace/partner-links", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: listing.id, margin }), signal: AbortSignal.timeout(15000),
          })
          const data = await response.json()
          if (!response.ok) throw new Error(data.error)
          setOffer({ url: new URL(data.url, window.location.origin).href, price: data.price })
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : "Could not create an offer.")
        } finally { setBusy(false) }
      }}>
        <label className="block">Custom margin (₹)<input className="ml-2 w-32 rounded-lg border p-2" type="number" min="0" max="1000000" step="1" value={margin} onChange={event => {setMargin(Number(event.target.value));setOffer(null)}} /></label>
        <p>{format(listing.price)} + {format(margin)} = <b>{format(Number(listing.price) + margin)}</b></p>
        <button className="rounded-lg bg-brand-indigo px-4 py-2 text-white" disabled={busy}>{busy ? "Creating…" : "Generate share link"}</button>
      </form>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
      {offer && <div className="mt-4 flex flex-wrap gap-3">
        <a className="underline" href={offer.url}>Open offer</a>
        <button type="button" onClick={downloadPoster} className="underline">Download poster</button>
        <a className="underline" href={"https://wa.me/?text=" + encodeURIComponent(listing.title + " · " + format(offer.price) + " " + offer.url)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
      </div>}
      <form method="dialog"><button className="mt-4 px-2 py-2">Close</button></form>
    </dialog>
  </>
}
