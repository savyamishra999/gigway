"use client"
import { useState } from "react"
import Link from "next/link"
import { ActivationView, trackActivation, useTrackFormStart } from "@/components/onboarding/ActivationTracking"

export default function QuickTalentProfile({ initial, publicHref }: { initial: { name: string; headline: string; skills: string[] }; publicHref?: string }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [saved, setSaved] = useState<typeof initial | null>(null)
  const started = useTrackFormStart("offer_service")
  const field = "mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
  return <section className="space-y-4 rounded-2xl border bg-white p-5 text-slate-900">
    <ActivationView journey="offer_service" />
    <div><h2 className="text-xl font-bold">Show clients what you can do</h2>
      <p className="mt-1 text-sm text-slate-600">Start with a headline and three skills. You can add work samples anytime.</p></div>
    <form className="space-y-3" onChange={() => { started(); setSaved(null); setMessage("") }} onSubmit={async event => {
      event.preventDefault()
      if (busy) return
      started()
      const form = new FormData(event.currentTarget)
      const name = initial.name || String(form.get("name") || "").trim()
      const headline = String(form.get("headline") || "").trim()
      const skills = [...new Set(String(form.get("skills") || "").split(",").map(skill => skill.trim()).filter(Boolean))]
      if (!name || !headline || skills.length < 3 || skills.length > 20 || skills.some(skill => skill.length > 60)) {
        trackActivation("offer_service", "save_failed")
        setMessage("Add a name, headline and between 3 and 20 comma-separated skills.")
        return
      }
      setBusy(true)
      try {
        const response = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...(!initial.name ? { full_name: name } : {}), tagline: headline, skills }) })
        if (!response.ok) throw new Error("Could not save. Try again.")
        trackActivation("offer_service", "save_succeeded")
        setSaved({ name, headline, skills })
        setMessage("Profile details saved.")
      } catch (error) {
        trackActivation("offer_service", "save_failed")
        setMessage(error instanceof Error ? error.message : "Could not save.")
      } finally { setBusy(false) }
    }}>
      {!initial.name && <label className="block text-sm font-semibold">Name<input className={field} name="name" maxLength={100} autoComplete="name" required /></label>}
      <label className="block text-sm font-semibold">Headline<input className={field} name="headline" maxLength={120} defaultValue={initial.headline} placeholder="e.g. Graphic designer for local shops" required /></label>
      <label className="block text-sm font-semibold">Skills<input className={field} name="skills" maxLength={400} defaultValue={initial.skills.join(", ")} placeholder="e.g. Canva, Logo design, Poster design" required /></label>
      <button disabled={busy} className="min-h-11 rounded-xl bg-indigo-600 px-4 font-semibold text-white">{busy ? "Saving..." : "Save and preview"}</button>
    </form>
    {message && <p role="status" className="text-sm">{message}</p>}
    {saved && <div className="space-y-2 rounded-xl bg-indigo-50 p-4"><p className="text-xs font-semibold text-indigo-800">Profile preview</p>
      <p className="font-bold">{saved.name}</p><p>{saved.headline}</p><p className="text-sm">{saved.skills.join(" · ")}</p>
      <Link href={publicHref || "/onboarding/profile?intent=freelancer"} className="inline-block text-sm font-bold text-indigo-700 underline">
        {publicHref ? "View your public profile" : "Continue setup to go public"}
      </Link></div>}
    <div className="flex flex-wrap gap-4 text-sm font-semibold text-indigo-700"><Link href="/profile/edit">Edit full profile</Link><Link href="/projects">Browse freelance projects</Link></div>
  </section>
}
