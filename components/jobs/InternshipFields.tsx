"use client"

import { useState } from "react"

export default function InternshipFields({ initialType = "", amount, duration }: {
  initialType?: string; amount?: number | string | null; duration?: number | null
}) {
  const [type, setType] = useState(initialType)
  const field = "mt-1 block w-full rounded-lg border border-brand-borderLight bg-white px-3 py-2 text-brand-midnight"
  return <fieldset className="grid gap-3 rounded-xl bg-white p-4 text-brand-midnight sm:grid-cols-2">
    <legend className="rounded-md bg-white px-2 font-bold">Internship terms</legend>
    <label>Stipend type<select name="stipend_type" value={type} onChange={event => setType(event.target.value)} required className={field}>
      <option value="">Select stipend type</option>
      <option value="paid">Paid internship</option>
      <option value="unpaid_certificate">Unpaid with certificate</option>
    </select></label>
    <label>Duration (months)<input name="duration_months" type="number" min="1" max="36" step="1" defaultValue={duration ?? ""} required className={field} /></label>
    {type === "paid" && <label>Monthly stipend (₹)<input name="stipend_amount" type="number" min="0.01" max="10000000" step="0.01" defaultValue={amount ?? ""} required className={field} /></label>}
  </fieldset>
}
