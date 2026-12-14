"use client"
import { useState } from "react"
import { cities } from "@/lib/onboarding/roles"

export default function ListingLocation({ job = false }: { job?: boolean }) {
  const [local, setLocal] = useState(false)
  const input = "mt-1 block w-full rounded-xl border bg-white px-3 py-2 text-brand-midnight"
  return <fieldset className="space-y-3 rounded-xl border p-4 text-brand-midnight">
    <legend className="font-bold">Work location</legend>
    <label className="block">Work mode<select className={input} name="work_mode" onChange={event => setLocal(event.target.value === "local")}>
      <option value="online">Online / Remote</option><option value="local">Local City</option>
    </select></label>
    {local && <>
      <label className="block">City<input className={input} name="target_city" list="listing-cities" required maxLength={100} /></label>
      <datalist id="listing-cities">{cities.map(city => <option key={city} value={city} />)}</datalist>
      {job && <label className="block">Area<input className={input} name="target_area" maxLength={100} /></label>}
    </>}
    {job && <label className="block">Hiring fee per referred hire (₹)<input className={input} name="hiring_commission" type="number" min="1" max="10000000" step="0.01" placeholder="Optional" /><span className="mt-1 block text-sm">Pay after a referred candidate joins. The referrer earns 75% and GigWay retains 25%.</span></label>}
  </fieldset>
}
