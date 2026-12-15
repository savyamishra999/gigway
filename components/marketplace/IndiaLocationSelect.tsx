"use client"

import { useState } from "react"
import { indiaStates, type IndiaLocation } from "@/lib/marketplace/india-location"

export default function IndiaLocationSelect({ initial, stateName = "state", districtName = "district", className = "", required = true }: {
  initial?: IndiaLocation | { state: string; district?: string } | null; stateName?: string; districtName?: string; className?: string; required?: boolean
}) {
  const [state, setState] = useState(initial?.state ?? "")
  const [district, setDistrict] = useState(initial?.district ?? "")
  const districts = indiaStates.find(item => item.state === state)?.districts ?? []
  const field = "block min-h-11 w-full min-w-0 rounded-lg border border-brand-borderLight bg-white px-2 text-sm text-brand-midnight"
  return <div className={`grid min-w-0 gap-2 sm:grid-cols-2 ${className}`}>
    <label className="min-w-0 text-sm font-semibold text-brand-midnight">State / UT
      <select name={stateName} required={required} className={field} value={state} onChange={event => {
        setState(event.target.value)
        setDistrict("")
      }}>
        <option value="">Select State / UT</option>
        {indiaStates.map(region => <option key={region.state}>{region.state}</option>)}
      </select>
    </label>
    <label className="min-w-0 text-sm font-semibold text-brand-midnight">District
      <select name={districtName} required={required} disabled={!state} className={field} value={district} onChange={event => setDistrict(event.target.value)}>
        <option value="">Select District</option>
        {districts.map(name => <option key={name}>{name}</option>)}
      </select>
    </label>
  </div>
}
