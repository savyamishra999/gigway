"use client"
import Link from "next/link"
import { useState } from "react"

export default function ProfileShareActions({ username, card = false }: { username: string; card?: boolean }) {
  const [message, setMessage] = useState("")
  const url = `https://gigway.in/${card ? "gig-card" : "u"}/${encodeURIComponent(username)}`
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMessage("Link copied.") }
    catch { setMessage("Copy is unavailable. Select and copy the link below.") }
  }
  const button = "min-h-11 rounded-lg border border-brand-borderLight px-3 py-2"
  return <div className="mt-4 space-y-2 text-sm font-semibold text-brand-indigo">
    <div className="flex flex-wrap items-start gap-2">
      <details className="relative">
        <summary className={button + " flex cursor-pointer items-center"}>{card ? "Share card" : "Share profile"}</summary>
        <div className="absolute z-20 mt-1 grid min-w-44 gap-1 rounded-lg border bg-white p-2 shadow-lg">
          <button type="button" onClick={() => void copy()} className="px-2 py-2 text-left">Copy link</button>
          <Link prefetch={false} href={`https://wa.me/?text=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer" className="px-2 py-2">Share on WhatsApp</Link>
        </div>
      </details>
      {card && <button type="button" onClick={() => window.print()} className={button}>Print public preview</button>}
      <Link prefetch={false} href="/profile/gigcard" className={button}>Design GigCard</Link>
    </div>
    {message && <p role="status" className="break-all text-xs text-brand-slate">{message} {message.startsWith("Copy is unavailable") && url}</p>}
  </div>
}
