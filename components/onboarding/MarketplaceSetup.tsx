"use client"
import { useRef, useState } from "react"
import { BriefcaseBusiness, Search, Store, UsersRound, X } from "lucide-react"
import { categories, channels, jobSeekerCategories, roles, workModes, type Role } from "@/lib/onboarding/roles"
import IndiaLocationSelect from "@/components/marketplace/IndiaLocationSelect"
import type { IndiaLocation } from "@/lib/marketplace/india-location"
import CandidateTerms from "@/components/marketplace/CandidateTerms"
import { ImageUploader } from "@/components/ui/image-uploader"

const field = "block min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-indigo-500"
const button = "min-h-11 w-full rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60 sm:w-auto"

export function SetupForm({ children, operation, role, initialAvatar }: {
  children: React.ReactNode; operation: string; role?: Role; initialAvatar?: string | null
}) {
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [avatar, setAvatar] = useState<string>()
  const [uploading, setUploading] = useState(false)
  return <form className="space-y-4" onSubmit={async event => {
    event.preventDefault()
    if (busy || uploading) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/onboarding", { method: "POST", body: form, signal: AbortSignal.timeout(45000) })
      const result = await response.json()
      if (!response.ok || !result.next) throw new Error(result.error || "Could not save. Try again.")
      window.location.assign(result.next)
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save. Try again.")
      setBusy(false)
    }
  }}>
    <input type="hidden" name="operation" value={operation} />
    {role && <input type="hidden" name="role" value={role} />}
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      {operation === "profile" && <>
        <ImageUploader label="Add profile photo (optional)" value={avatar ?? initialAvatar ?? undefined}
          onChange={setAvatar} onBusyChange={setUploading} guidance="You can add a photo later from your dashboard." />
        {avatar !== undefined && <input type="hidden" name="avatar_url" value={avatar} />}
      </>}
      {children}
    </fieldset>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button className={button} disabled={busy || uploading}>{busy ? "Saving…" : "Continue"}</button>
  </form>
}

export function Input({ label, ...props }: React.ComponentProps<"input"> & { label: string }) {
  return <label className="block space-y-1 font-semibold">{label}<input className={field} maxLength={100} required {...props} /></label>
}

function OptionalAudioIntro() {
  const input = useRef<HTMLInputElement>(null)
  const [selected, setSelected] = useState(false)

  return <div className="space-y-1">
    <label htmlFor="private-audio-intro" className="block font-semibold">Private audio intro (optional, PCM WAV, up to 30 seconds)</label>
    <div className="flex items-center gap-2">
      <input ref={input} id="private-audio-intro" name="audio" type="file" accept=".wav,audio/wav"
        className={field} onChange={event => setSelected(Boolean(event.currentTarget.files?.length))} />
      {selected && <button type="button" aria-label="Remove selected audio intro" title="Remove selected audio intro"
        className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 focus-visible:outline-indigo-600"
        onClick={() => {
          if (!input.current) return
          input.current.value = ""
          setSelected(false)
          input.current.focus()
        }}><X className="size-5" aria-hidden="true" /></button>}
    </div>
  </div>
}

function Choice({ name, label, options, onChange }: { name: string; label: string; options: string[]; onChange?: (value: string) => void }) {
  return <label className="block space-y-1 font-semibold">{label}
    <select name={name} className={field} required defaultValue="" onChange={event => onChange?.(event.target.value)}>
      <option value="" disabled>Select an option</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
  </label>
}

export function RoleFields({ role, location }: { role: Role; location?: IndiaLocation | null }) {
  const [entity, setEntity] = useState("")
  const [jobCategory, setJobCategory] = useState("")
  const [freelanceCategory, setFreelanceCategory] = useState("")
  switch (role) {
    case "employer": return <>
      <Choice name="entity" label="Entity type" options={["Company", "Individual"]} onChange={setEntity} />
      <Input name="business" label={entity === "Company" ? "Business / showroom name" : "Business / showroom name (optional)"} required={entity === "Company"} />
      <Input name="industry" label="Industry" />
    </>
    case "freelancer": return <>
      <Choice name="category" label="Primary category" options={categories} onChange={setFreelanceCategory} />
      {freelanceCategory === "Other" && <Input name="custom_category" label="Enter your primary category" placeholder="e.g. Podcast Editing" />}
      <Input name="skills" label="Top skills (up to five, separated by commas)" maxLength={500} />
      <Choice name="mode" label="Work mode" options={workModes} />
      <IndiaLocationSelect initial={location} stateName="preferred_state" districtName="preferred_district" />
      <Input name="rate" label="Starting service rate (₹)" type="number" min={1} max={10000000} step={1} />
    </>
    case "job_seeker": return <>
      <CandidateTerms />
      <Choice name="preference" label="Work preference" options={workModes} />
      <IndiaLocationSelect initial={location} stateName="preferred_state" districtName="preferred_district" />
      <Choice name="category" label="Job category" options={jobSeekerCategories} onChange={setJobCategory} />
      {jobCategory === "Other" && <Input name="custom_category" label="Enter your job category" placeholder="e.g. Event Coordinator" />}
      <Input name="resume" label="Private resume (PDF, up to 3 MB)" type="file" accept="application/pdf,.pdf" />
      <OptionalAudioIntro />
    </>
    case "gig_partner": return <>
      <fieldset className="space-y-3"><legend className="font-bold">Promotion channels</legend>
        {channels.map(channel => <label key={channel} className="flex items-center gap-3"><input type="checkbox" name="channels" value={channel} />{channel}</label>)}
      </fieldset>
      <section className="rounded-xl bg-brand-ivory p-4">
        <h2 className="font-bold">How custom margins work</h2>
        <p className="mt-2 text-sm">Start with the provider's price, add your margin, then share the final price. For example, a ₹1,000 service with a ₹200 margin gives a ₹1,200 customer price before fees. Margin settings will open with service checkout.</p>
      </section>
    </>
    case "consultant": return <>
      <Input name="agency" label="Agency / recruiter name" />
      <Choice name="specialization" label="Hiring specialization" options={workModes} />
      <Input name="team_size" label="Team size" type="number" min={1} max={10000} step={1} />
    </>
  }
}

export function RoleCards({ next }: { next?: string }) {
  const [partner, setPartner] = useState(false)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState("")
  async function startRole(role: Role) {
    if (starting) return
    setStarting(true)
    setError("")
    try {
      const form = new FormData()
      form.set("operation", "start")
      form.set("role", role)
      if (next) form.set("next", next)
      const response = await fetch("/api/onboarding", { method: "POST", body: form, signal: AbortSignal.timeout(15000) })
      const data = await response.json()
      if (!response.ok || !data.next) throw new Error(data.error || "Could not open this dashboard.")
      window.location.assign(data.next)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open this dashboard.")
      setStarting(false)
    }
  }
  const card = "block rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-indigo-400 focus-visible:outline-indigo-600"
  const entries = [
    ["employer", "Hire Talent / Post Work", "For companies and individuals", BriefcaseBusiness, "bg-indigo-100 text-indigo-700"],
    ["freelancer", "Offer Freelance Services", "For online skill workers", Store, "bg-violet-100 text-violet-700"],
    ["job_seeker", "Find a Job or Internship", "Local jobs, remote roles and student internships", Search, "bg-amber-100 text-amber-800"],
  ] as const
  return <>
    <div className="grid grid-cols-2 gap-2.5">
      {entries.map(([role, title, detail, Icon, color]) => <button type="button" className={card} key={role} disabled={starting} onClick={() => void startRole(role)}>
        <span className={`mb-2 grid size-9 place-items-center rounded-xl ${color}`}><Icon className="size-4" aria-hidden="true" /></span><b className="block text-sm leading-tight">{title}</b><p className="mt-1 text-xs text-slate-600">{detail}</p></button>)}
      <button type="button" className={card} aria-expanded={partner} aria-controls="partner-roles" onClick={() => setPartner(!partner)}>
        <span className="mb-2 grid size-9 place-items-center rounded-xl bg-emerald-100 text-emerald-800"><UsersRound className="size-4" aria-hidden="true" /></span><b className="block text-sm leading-tight">Earn via Network</b><p className="mt-1 text-xs text-slate-600">Resell services or help businesses hire</p></button>
    </div>
    {partner && <div id="partner-roles" className="mt-4 grid gap-4 sm:grid-cols-2">
      {(["gig_partner", "consultant"] as const).map(role => <button type="button" key={role} className={card} disabled={starting} onClick={() => void startRole(role)}>{roles[role].title}{role === "gig_partner" ? " (Reseller)" : " (Recruiter)"}</button>)}
    </div>}
    {starting && <p role="status" className="mt-3 text-sm text-slate-600">Opening dashboard?</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </>
}
