"use client"
import { useEffect, useRef } from "react"
import Link from "next/link"

export default function PostWork({ open, showTrigger = true }: { open: boolean; showTrigger?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
  }, [open])
  return <>
    {showTrigger && <button className="rounded-xl bg-brand-indigo px-5 py-3 font-bold text-white" onClick={() => dialog.current?.showModal()}>Post Work</button>}
    <dialog ref={dialog} aria-labelledby="post-work-title" className="m-auto w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-6 text-brand-midnight backdrop:bg-black/50">
      <h2 id="post-work-title" className="text-xl font-bold">Post Work</h2>
      <div className="my-5 grid gap-3">
        <Link href="/jobs/new" className="rounded-xl border p-3 font-semibold">Post a job</Link>
        <Link href="/jobs/new?type=internship" className="rounded-xl border p-3 font-semibold">Post an internship</Link>
        <Link href="/projects/new" className="rounded-xl border p-3 font-semibold">Post a freelance project</Link>
        <Link href="/gigs/new" className="rounded-xl border p-3 font-semibold">Offer a freelance service</Link>
      </div>
      <form method="dialog"><button className="px-3 py-2 font-semibold">Close</button></form>
    </dialog>
  </>
}
