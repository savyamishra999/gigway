"use client"

import { createContext, Suspense, useContext, useEffect, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useAuthUi } from "@/components/layout/AuthUiProvider"
import IndiaLocationSelect from "./IndiaLocationSelect"
import { indiaLocation, legacyIndiaLocation, type IndiaLocation } from "@/lib/marketplace/india-location"

export type MarketplaceMode = "online" | "local"
const ModeContext = createContext<{ mode: MarketplaceMode; setMode: (mode: MarketplaceMode) => void }>({ mode: "online", setMode: () => {} })

export function useMarketplaceMode() { return useContext(ModeContext) }

function ModeFromUrl() {
  const params = useSearchParams()
  const { setMode } = useMarketplaceMode()
  const mode = params.get("mode")
  useEffect(() => {
    // Auth uses mode=join; it must never become a marketplace preference.
    const cookie = document.cookie.split("; ").find(item => item.startsWith("gigway_marketplace="))
    const savedMode = new URLSearchParams(cookie?.slice("gigway_marketplace=".length)).get("mode")
    if (mode === "online" || mode === "local") setMode(mode)
    else setMode(savedMode === "local" ? "local" : "online")
  }, [mode, setMode])
  return null
}

export function MarketplaceModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<MarketplaceMode>("online")
  return <ModeContext.Provider value={{ mode, setMode }}>
    <Suspense fallback={null}><ModeFromUrl /></Suspense>
    {children}
  </ModeContext.Provider>
}

export default function MarketplaceModeSwitch() {
  return <Suspense fallback={null}><MarketplaceModeControls /></Suspense>
}

function MarketplaceModeControls() {
  const { mode, setMode } = useMarketplaceMode()
  const pathname = usePathname()
  const router = useRouter()
  const params = useSearchParams()
  const { user } = useAuthUi()
  const [profileLocation, setProfileLocation] = useState<{ owner: string; location: IndiaLocation | null }>({ owner: "", location: null })
  useEffect(() => {
    if (!user?.id) return
    const controller = new AbortController()
    fetch("/api/onboarding", { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (data && !controller.signal.aborted) setProfileLocation({ owner: user.id, location: indiaLocation(data.home_state, data.home_district) ?? legacyIndiaLocation(data.city) }) })
      .catch(() => {})
    return () => controller.abort()
  }, [user?.id])
  const [savedLocation, setSavedLocation] = useState<IndiaLocation | null>(null)
  useEffect(() => {
    const cookie = document.cookie.split("; ").find(item => item.startsWith("gigway_marketplace="))
    const preference = new URLSearchParams(cookie?.slice("gigway_marketplace=".length))
    setSavedLocation(indiaLocation(preference.get("state"), preference.get("district")) ?? legacyIndiaLocation(preference.get("city")))
  }, [pathname])
  const explicit = params.has("state") || params.has("district") || params.has("city")
  const location = explicit
    ? params.has("state") || params.has("district") ? indiaLocation(params.get("state"), params.get("district")) : legacyIndiaLocation(params.get("city"))
    : savedLocation ?? (profileLocation.owner === user?.id ? profileLocation.location : null)
  // Keep auth and payment query parameters owned by their existing flows.
  if (/^\/(login|auth|onboarding|admin|payment|tools|profile|subscribe|buy-connects)(\/|$)/.test(pathname)) return null
  const choose = (next: MarketplaceMode, selected = location) => {
    const url = new URL(window.location.href)
    url.searchParams.set("mode", next)
    url.searchParams.delete("city")
    url.searchParams.delete("state")
    url.searchParams.delete("district")
    if (next === "local" && selected) {
      url.searchParams.set("state", selected.state)
      url.searchParams.set("district", selected.district)
    }
    const preference = new URLSearchParams({ mode: next, ...selected })
    document.cookie = "gigway_marketplace=" + preference + "; Path=/; SameSite=Lax; Max-Age=2592000"
    setSavedLocation(selected)
    setMode(next)
    router.push(`${url.pathname}${url.search}${url.hash}`, { scroll: false })
  }
  return <div className="border-t border-brand-borderLight px-2 py-2">
    <div role="group" aria-label="Marketplace mode" className="mx-auto grid max-w-lg grid-cols-2 gap-1 rounded-xl bg-brand-ivory p-1">
      {([{ value: "online", label: pathname.startsWith("/dashboard") ? "🌐 Online" : "🌐 Online Freelance" }, { value: "local", label: location ? "📍 Local City: " + location.district : "📍 Local City" }] as const).map(item =>
        <button key={item.value} type="button" aria-pressed={mode === item.value} onClick={() => choose(item.value)}
          className={`min-h-11 break-words rounded-lg px-2 py-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-indigo sm:text-sm ${mode === item.value ? "bg-brand-indigo text-white shadow-soft" : "text-brand-slate hover:bg-white"}`}>
          {item.label}
        </button>)}
    </div>
    {mode === "local" && <form className="mx-auto mt-2 grid max-w-lg grid-cols-[minmax(0,1fr)_auto] items-end gap-2" onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const selected = indiaLocation(fields.get("state"), fields.get("district"))
      if (selected) choose("local", selected)
    }}>
      <IndiaLocationSelect key={location ? location.state + "/" + location.district : ""} initial={location} />
      <button className="min-h-11 shrink-0 rounded-lg bg-brand-indigo px-3 text-sm font-bold text-white">Apply</button>
    </form>}
  </div>
}
