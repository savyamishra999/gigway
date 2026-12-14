"use client"
import { useState } from "react"
import IndiaLocationSelect from "./IndiaLocationSelect"
import type { IndiaLocation } from "@/lib/marketplace/india-location"

export default function ListingLocation({ job = false, internship = false, initialMode = "online", initialLocation, initialArea, initialCommission }: {
  job?: boolean; internship?: boolean; initialMode?: string; initialLocation?: IndiaLocation | null; initialArea?: string; initialCommission?: string
}) {
  const [local, setLocal] = useState(initialMode === "local")
  const input = "mt-1 block w-full rounded-xl border bg-white px-3 py-2 text-brand-midnight"
  return <fieldset className="space-y-3 rounded-xl border border-brand-borderLight bg-white p-4 text-brand-midnight">
    <legend className="font-bold">Work location</legend>
    <label className="block">Work mode<select className={input} name="work_mode" defaultValue={initialMode} onChange={event => setLocal(event.target.value === "local")}>
      <option value="online">Online / Remote</option><option value="local">Local City</option>
    </select></label>
    {local && <>
      <IndiaLocationSelect stateName="target_state" districtName="target_district" initial={initialLocation} />
      {job && <label className="block">Area<input className={input} name="target_area" defaultValue={initialArea} maxLength={100} /></label>}
    </>}
    {job && <label className="block">{internship ? "Per-selection hiring commission (₹)" : "Hiring fee per referred hire (₹)"}<input className={input} name="hiring_commission" type="number" min="0" max="10000000" step="0.01" defaultValue={initialCommission} placeholder="Optional" /><span className="mt-1 block text-sm">Pay after the referred candidate joins. The referrer earns 75% and GigWay retains 25%.</span></label>}
  </fieldset>
}
