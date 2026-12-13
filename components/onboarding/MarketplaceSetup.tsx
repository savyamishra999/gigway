"use client"
import { useState } from "react"
import Link from "next/link"
import { categories, channels, cities, jobCategories, roles, workModes, type Role } from "@/lib/onboarding/roles"

const field = "block w-full min-w-0 rounded-xl border border-brand-borderLight bg-white px-3 py-3 text-brand-midnight"
const button = "rounded-xl bg-brand-indigo px-5 py-3 font-bold text-white disabled:opacity-60"

export function SetupForm({ children, operation, role }: { children: React.ReactNode; operation: string; role?: Role }) {
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  return <form className="space-y-4" onSubmit={async event => {
    event.preventDefault()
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
    <fieldset disabled={busy} className="min-w-0 space-y-4">{children}</fieldset>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button className={button} disabled={busy}>{busy ? "Saving…" : "Continue"}</button>
  </form>
}

export function Input({ label, ...props }: React.ComponentProps<"input"> & { label: string }) {
  return <label className="block space-y-1 font-semibold">{label}<input className={field} maxLength={100} required {...props} /></label>
}

export function City({ name, label, initial }: { name: string; label: string; initial?: string }) {
  return <><Input label={label} name={name} defaultValue={initial} list={name + "-cities"} autoComplete="address-level2" />
    <datalist id={name + "-cities"}>{cities.map(city => <option key={city} value={city} />)}</datalist></>
}

function Choice({ name, label, options, onChange }: { name: string; label: string; options: string[]; onChange?: (value: string) => void }) {
  return <label className="block space-y-1 font-semibold">{label}
    <select name={name} className={field} required defaultValue="" onChange={event => onChange?.(event.target.value)}>
      <option value="" disabled>Select an option</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
  </label>
}

export function RoleFields({ role, city }: { role: Role; city?: string }) {
  const [entity, setEntity] = useState("")
  switch (role) {
    case "employer": return <>
      <Choice name="entity" label="Entity type" options={["Company", "Individual"]} onChange={setEntity} />
      <Input name="business" label={entity === "Company" ? "Business / showroom name" : "Business / showroom name (optional)"} required={entity === "Company"} />
      <Input name="industry" label="Industry" />
    </>
    case "freelancer": return <>
      <Choice name="category" label="Primary category" options={categories} />
      <Input name="skills" label="Top skills (up to five, separated by commas)" maxLength={500} />
      <Choice name="mode" label="Work mode" options={workModes} />
      <Input name="rate" label="Starting service rate (₹)" type="number" min={1} max={10000000} step={1} />
    </>
    case "job_seeker": return <>
      <Choice name="preference" label="Work preference" options={workModes} />
      <City name="preferred_city" label="Preferred city" initial={city} />
      <Choice name="category" label="Job category" options={jobCategories} />
      <Input name="resume" label="Private resume (PDF, up to 3 MB)" type="file" accept="application/pdf,.pdf" />
      <Input name="audio" label="Private audio intro (optional, PCM WAV, up to 30 seconds)" type="file" accept=".wav,audio/wav" required={false} />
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

export function RoleCards() {
  const [partner, setPartner] = useState(false)
  const card = "block min-h-32 rounded-2xl border border-brand-borderLight bg-white p-5 text-left shadow-soft hover:border-brand-indigo focus-visible:outline-brand-indigo"
  const entries = [
    ["employer", "Hire Talent / Post Work", "For companies and individuals"],
    ["freelancer", "Offer Freelance Services", "For online skill workers"],
    ["job_seeker", "Find a Job", "Full-time or part-time, local or remote"],
  ]
  return <>
    <div className="grid gap-4 sm:grid-cols-2">
      {entries.map(([role, title, detail]) => <Link className={card} key={role} href={"/onboarding/setup/" + role}><b>{title}</b><p className="mt-2 text-sm text-brand-slate">{detail}</p></Link>)}
      <button type="button" className={card} aria-expanded={partner} aria-controls="partner-roles" onClick={() => setPartner(!partner)}><b>Earn via Network</b><p className="mt-2 text-sm text-brand-slate">Resell services or help businesses hire</p></button>
    </div>
    {partner && <div id="partner-roles" className="mt-4 grid gap-4 sm:grid-cols-2">
      {(["gig_partner", "consultant"] as const).map(role => <Link key={role} className={card} href={"/onboarding/setup/" + role}>{roles[role].title}{role === "gig_partner" ? " (Reseller)" : " (Recruiter)"}</Link>)}
    </div>}
  </>
}
