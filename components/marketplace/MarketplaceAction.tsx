"use client"

import { useId, useRef, useState } from "react"
import { createPortal } from "react-dom"

type Props = { kind: "service" | "job" | "project"; listingId: string; title: string; className?: string }

export default function MarketplaceAction({ kind, listingId, title, className = "" }: Props) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [mounted, setMounted] = useState(false)
  const heading = useId()
  const description = useId()
  const label = kind === "service" ? "Book Service" : "Apply Now"
  return <>
    <button ref={trigger} type="button" aria-haspopup="dialog" onClick={() => setMounted(true)}
      className={`relative min-h-11 rounded-xl bg-brand-indigo px-5 py-3 text-sm font-bold text-white hover:bg-brand-indigoDark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-indigo ${className}`}>
      {label}
    </button>
    {mounted && createPortal(<dialog ref={node => { dialog.current = node; if (node && !node.open) node.showModal() }}
      aria-labelledby={heading} aria-describedby={description} data-listing-id={listingId} data-listing-kind={kind}
      onClose={() => { setMounted(false); trigger.current?.focus() }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-brand-borderLight bg-white p-6 text-brand-midnight shadow-2xl backdrop:bg-black/50">
      <h2 id={heading} className="text-xl font-extrabold">{kind === "service" ? "Service booking" : "Application"}</h2>
      <p className="mt-3 break-words font-semibold">{title}</p>
      <p id={description} className="mt-3 text-sm leading-6 text-brand-slate">{kind === "service"
        ? "Online booking is coming soon. No order has been placed and no payment has been taken."
        : "The new application experience is coming soon. No application has been submitted."}</p>
      <button type="button" autoFocus onClick={() => dialog.current?.close()} className="mt-6 min-h-11 w-full rounded-xl border border-brand-borderLight px-4 py-3 font-bold hover:bg-brand-ivory">Continue browsing</button>
    </dialog>, document.body)}
  </>
}
