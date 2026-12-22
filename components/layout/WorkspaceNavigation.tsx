"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { SegmentedLinks } from "@/components/marketplace/WorkspaceUI"
import { dashboard, type Role } from "@/lib/onboarding/roles"
import { workspaceTabs } from "@/lib/onboarding/workspace-tabs"

export default function WorkspaceNavigation({ role }: { role: Role }) {
  const pathname = usePathname()
  const search = useSearchParams()
  const href = dashboard(role)
  const sections = workspaceTabs[role].filter(([key]) => !["wallet", "links", "orders"].includes(key))
  const requested = search.get("tab")
  const requestedSection = requested === "candidates" && role === "gig_partner" ? "job-cvs" :
    requested || (role === "job_seeker" && search.get("type") === "internship" ? "internships" : sections[0][0])
  const selected = workspaceTabs[role].some(([key]) => key === requestedSection) ? requestedSection : sections[0][0]
  const items = sections.map(([key, text]) => {
    const params = new URLSearchParams({ tab: key })
    for (const name of ["mode", "state", "district", "city"]) {
      const value = search.get(name)
      if (value) params.set(name, value)
    }
    return { href: href + "?" + params + "#work", text, active: pathname === href && selected === key }
  })
  return <SegmentedLinks label="Dashboard sections" items={items} />
}
