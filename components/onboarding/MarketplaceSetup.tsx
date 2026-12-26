"use client"
import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { BriefcaseBusiness, Search, Store, GraduationCap } from "lucide-react"
import { categories, employerIndustries, employerTeamSizes, employerTypes, roles, smartQualifications, smartExperience, workModes, type DirectRole, type Role } from "@/lib/onboarding/roles"
import IndiaLocationSelect from "@/components/marketplace/IndiaLocationSelect"
import type { IndiaLocation } from "@/lib/marketplace/india-location"
import { ImageUploader } from "@/components/ui/image-uploader"

const field = "block min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-indigo-500"
const button = "min-h-11 w-full rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60 sm:w-auto"

export function SetupForm({ children, operation, role, initialAvatar, googleAvatar, submitLabel = "Continue" }: {
  children: React.ReactNode; operation: string; role?: Role; initialAvatar?: string | null; googleAvatar?: string; submitLabel?: string
}) {
  const router = useRouter()
  const submitting = useRef(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [savedDestination, setSavedDestination] = useState("")
  const [avatar, setAvatar] = useState<string>()
  const [uploading, setUploading] = useState(false)
  const [importingPhoto, setImportingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState("")
  async function useGooglePhoto() {
    setImportingPhoto(true)
    setPhotoError("")
    try {
      const response = await fetch("/api/identity/google-avatar", { method: "POST", signal: AbortSignal.timeout(8000) })
      const result = await response.json()
      if (!response.ok || !result.avatarUrl) throw new Error(result.error || "Google photo could not be imported.")
      setAvatar(result.avatarUrl)
    } catch {
      setPhotoError("Google photo could not be imported. Upload a photo or continue.")
    } finally {
      setImportingPhoto(false)
    }
  }
  return <form className="space-y-4" onSubmit={async event => {
    event.preventDefault()
    if (submitting.current || uploading || importingPhoto) return
    const form = new FormData(event.currentTarget)
    submitting.current = true
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/onboarding", { method: "POST", body: form, signal: AbortSignal.timeout(45000) })
      const result = await response.json()
      if (!response.ok || !result.next) throw new Error(result.error || "Could not save. Try again.")
      setSavedDestination(result.next)
      router.replace(result.next)
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save. Try again.")
      submitting.current = false
      setBusy(false)
    }
  }}>
    <input type="hidden" name="operation" value={operation} />
    {role && <input type="hidden" name="role" value={role} />}
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      {operation === "profile" && <>
        <ImageUploader label="Add profile photo (optional)" value={avatar ?? initialAvatar ?? undefined} disabled={importingPhoto}
          onChange={setAvatar} onBusyChange={setUploading} guidance="You can add a photo later from your dashboard." />
        {googleAvatar && !initialAvatar && !avatar && <button type="button" disabled={uploading || importingPhoto}
          onClick={() => void useGooglePhoto()} className="min-h-10 rounded-lg border border-indigo-200 px-3 text-sm font-semibold text-indigo-700 disabled:opacity-60">
          {importingPhoto ? "Importing Google photo..." : "Use Google photo"}
        </button>}
        {photoError && <p role="alert" className="text-sm text-red-700">{photoError}</p>}
        {avatar !== undefined && <input type="hidden" name="avatar_url" value={avatar} />}
      </>}
      {children}
    </fieldset>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button className={button} disabled={busy || uploading || importingPhoto}>{savedDestination ? "Saved" : busy ? "Saving..." : submitLabel}</button>
    {savedDestination && <p role="status" className="text-sm text-slate-600">
      Opening the next step... <a href={savedDestination} className="font-semibold text-indigo-700 underline">Continue</a>
    </p>}
  </form>
}

export function Input({ label, ...props }: React.ComponentProps<"input"> & { label: string }) {
  return <label className="block space-y-1 font-semibold">{label}<input className={field} maxLength={100} required {...props} /></label>
}

type SmartCard = { qualification?: string; experience?: string; skills?: string[]; amount?: number; college?: string }
type RoleDetails = { category?: string; mode?: string; smart_card?: SmartCard }

function SmartCardFields({ role, initial }: { role: "freelancer" | "job_seeker" | "intern"; initial?: SmartCard }) {
  return <>
    <Choice name="qualification" label="Highest qualification" options={smartQualifications} initial={initial?.qualification} />
    <Choice name="experience" label="Experience level" options={smartExperience} initial={initial?.experience} />
    <Input name="skills" label="Top 3 to 5 skills, separated by commas" maxLength={500} defaultValue={initial?.skills?.join(", ")} />
    <Input name="amount" label={role === "freelancer" ? "Starting hourly or project rate (INR)" : "Expected monthly pay (INR)"} type="number" min={role === "freelancer" ? 1 : 0} max={10000000} step={1} defaultValue={initial?.amount} />
    {role === "intern" && <Input name="college" label="College / institution" defaultValue={initial?.college} />}
  </>
}

function Choice({ name, label, options, initial, onChange }: { name: string; label: string; options: string[]; initial?: string; onChange?: (value: string) => void }) {
  return <label className="block space-y-1 font-semibold">{label}
    <select name={name} className={field} required defaultValue={initial && options.includes(initial) ? initial : ""} onChange={event => onChange?.(event.target.value)}>
      <option value="" disabled>Select an option</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
  </label>
}

export function RoleFields({ role, location, details }: { role: Role; location?: IndiaLocation | null; details?: RoleDetails }) {
  const [entity, setEntity] = useState("")
  const [sector, setSector] = useState("")
  const knownCategory = details?.category && categories.includes(details.category) ? details.category : details?.category ? "Other" : ""
  const [freelanceCategory, setFreelanceCategory] = useState(knownCategory)
  switch (role) {
    case "employer": return <>
      <Choice name="entity" label="Employer type" options={employerTypes} onChange={setEntity} />
      {entity && entity !== "Individual" && <p className="text-sm text-slate-600">After saving, you can create a Company Page and publish under your organization name.</p>}
      {entity === "Individual" && <p className="text-sm text-slate-600">Use your personal profile to post work and hire directly.</p>}
      {entity && entity !== "Individual" && <>
        <Input name="business" label="Business or organization name" />
        <Choice name="team_size" label="Team size" options={employerTeamSizes} />
      </>}
      <Choice name="industry" label="Industry / sector" options={employerIndustries} onChange={setSector} />
      {sector === "Other" && <Input name="custom_industry" label="Enter industry or sector" />}
      <IndiaLocationSelect initial={location} stateName="employer_state" districtName="employer_district" />
    </>
    case "freelancer": return <>
      <Choice name="category" label="Primary category" options={categories} initial={knownCategory} onChange={setFreelanceCategory} />
      {freelanceCategory === "Other" && <Input name="custom_category" label="Enter your primary category" placeholder="e.g. Podcast Editing" defaultValue={knownCategory === "Other" ? details?.category : undefined} />}
      <SmartCardFields role="freelancer" initial={details?.smart_card} />
      <Choice name="mode" label="Work mode" options={workModes} initial={details?.mode} />
      <IndiaLocationSelect initial={location} stateName="preferred_state" districtName="preferred_district" />
    </>
    case "job_seeker":
    case "intern": return <SmartCardFields role={role} initial={details?.smart_card} />

  }
}

export function RoleCards({ next, allowed, preferred }: { next?: string; allowed?: DirectRole[]; preferred?: DirectRole }) {
  const router = useRouter()
  const submitting = useRef(false)
  const [starting, setStarting] = useState(false)
  const [destination, setDestination] = useState("")
  const [error, setError] = useState("")
  async function startRole(role: Role) {
    if (submitting.current) return
    submitting.current = true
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
      setDestination(data.next)
      router.push(data.next)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open this dashboard.")
      submitting.current = false
      setStarting(false)
    }
  }
  const card = "block rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-indigo-400 focus-visible:outline-indigo-600"
  const entries = [
    ["employer", "Hire Talent / Post Work", "For companies and individuals", BriefcaseBusiness, "bg-indigo-100 text-indigo-700"],
    ["freelancer", "Offer Freelance Services", "For online skill workers", Store, "bg-violet-100 text-violet-700"],
    ["job_seeker", "Find a Job", "Browse local and remote jobs", Search, "bg-amber-100 text-amber-800"],
    ["intern", "Find an Internship", "Paid and certificate internships", GraduationCap, "bg-emerald-100 text-emerald-800"],
  ] as const
  return <>
    <div className="grid grid-cols-2 gap-2.5">
      {entries.filter(([role]) => !allowed || allowed.includes(role)).map(([role, title, detail, Icon, color]) => <button type="button" className={card} key={role} disabled={starting} onClick={() => void startRole(role)}>
        <span className={`mb-2 grid size-9 place-items-center rounded-xl ${color}`}><Icon className="size-4" aria-hidden="true" /></span>{role === preferred && <span className="mb-2 inline-block rounded-full bg-indigo-100 px-2 py-1 text-xs font-semibold text-indigo-800">Suggested</span>}<b className="block text-sm leading-tight">{title}</b><p className="mt-1 text-xs text-slate-600">{detail}</p></button>)}
    </div>
    {starting && <p role="status" className="mt-3 text-sm text-slate-600">
      {destination ? <>Opening role setup... <a href={destination} className="font-semibold text-indigo-700 underline">Continue</a></> : "Saving your role choice..."}
    </p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </>
}
