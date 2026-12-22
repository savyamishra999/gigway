"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { isDirectRole, roles, type Role } from "@/lib/onboarding/roles"

const directRoles = Object.keys(roles).filter(isDirectRole)

export default function SwitchRole({ userId }: { userId: string }) {
  const [opened, setOpened] = useState(false)
  const [state, setState] = useState<{ active?: Role; roles?: Role[]; allowed?: Role[]; track?: string }>({})
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/onboarding", { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Your roles could not be loaded.")
        return response.json()
      })
      .then(setState).catch(() => { if (!controller.signal.aborted) setError("Your roles could not be loaded. Reload and try again.") })
    return () => controller.abort()
  }, [userId])
  if (state.track === "employer") return null
  return <div data-personal-role-switch className="relative shrink-0">
    <button type="button" aria-expanded={opened} onClick={() => setOpened(!opened)} className="min-h-11 whitespace-nowrap rounded-lg px-2 text-xs font-bold text-brand-indigo">Switch Role <span aria-hidden="true">▾</span></button>
    {opened && <div className="fixed inset-x-3 top-14 z-50 max-h-[calc(100dvh-5rem)] overflow-y-auto sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:w-52 rounded-xl border border-brand-borderLight bg-white p-2 shadow-elevated">
      {directRoles.filter(role => !state.allowed || state.allowed.includes(role)).map(role => <button key={role} type="button" disabled={busy || !state.roles || state.active === role} aria-current={state.active === role ? "true" : undefined}
        className="block min-h-11 w-full rounded-lg px-3 text-left text-sm text-brand-midnight hover:bg-brand-ivory"
        onClick={async () => {
          setBusy(true)
          setError("")
          try {
            const response = await fetch("/api/onboarding", {
              method: "POST", body: new URLSearchParams({ operation: state.roles?.includes(role) ? "switch" : "start", role }), signal: AbortSignal.timeout(15000),
            })
            const result = await response.json()
            if (!response.ok) throw new Error(result.error)
            window.location.assign(result.next)
          } catch {
            setError("Could not switch roles. Try again.")
            setBusy(false)
          }
        }}>{roles[role].title}{state.active === role ? " ✓" : state.roles && !state.roles.includes(role) ? " · Set up" : ""}</button>)}
      <Link className="block rounded-lg p-3 text-sm font-bold text-brand-indigo" href="/onboarding/select-role" onClick={() => setOpened(false)}>+ Add Another Role</Link>
      {error && <p role="alert" className="p-2 text-sm text-red-700">{error}</p>}
    </div>}
  </div>
}
