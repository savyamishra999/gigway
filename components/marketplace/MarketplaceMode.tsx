"use client"

import { createContext, Suspense, useContext, useEffect, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useAuthUi } from "@/components/layout/AuthUiProvider"
import { cities } from "@/lib/onboarding/roles"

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
  const [profileCity, setProfileCity] = useState({ owner: "", city: "" })
  useEffect(() => {
    if (!user?.id) return
    const controller = new AbortController()
    fetch("/api/onboarding", { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (data && !controller.signal.aborted) setProfileCity({ owner: user.id, city: data.city || "" }) })
      .catch(() => {})
    return () => controller.abort()
  }, [user?.id])
  const [savedCity, setSavedCity] = useState("")
  useEffect(() => {
    const cookie = document.cookie.split("; ").find(item => item.startsWith("gigway_marketplace="))
    setSavedCity(new URLSearchParams(cookie?.slice("gigway_marketplace=".length)).get("city") || "")
  }, [pathname])
  const city = params.get("city") ?? (savedCity || (profileCity.owner === user?.id ? profileCity.city : ""))
  // Keep auth and payment query parameters owned by their existing flows.
  if (/^\/(login|auth|onboarding|admin|payment|tools|profile|subscribe|buy-connects)(\/|$)/.test(pathname)) return null
  const choose = (next: MarketplaceMode, selectedCity = city) => {
    const url = new URL(window.location.href)
    url.searchParams.set("mode", next)
    if (next === "local" && selectedCity) url.searchParams.set("city", selectedCity)
    else url.searchParams.delete("city")
    const preference = new URLSearchParams({ mode: next, ...(next === "local" && selectedCity ? { city: selectedCity } : {}) })
    document.cookie = "gigway_marketplace=" + preference + "; Path=/; SameSite=Lax; Max-Age=2592000"
    setSavedCity(next === "local" ? selectedCity : "")
    setMode(next)
    router.push(`${url.pathname}${url.search}${url.hash}`, { scroll: false })
  }
  return <div className="border-t border-brand-borderLight px-2 py-2">
    <div role="group" aria-label="Marketplace mode" className="mx-auto grid max-w-lg grid-cols-2 gap-1 rounded-xl bg-brand-ivory p-1">
      {([{ value: "online", label: pathname.startsWith("/dashboard") ? "🌐 Online" : "🌐 Online Freelance" }, { value: "local", label: city ? "📍 Local City: " + city : "📍 Local City" }] as const).map(item =>
        <button key={item.value} type="button" aria-pressed={mode === item.value} onClick={() => choose(item.value)}
          className={`min-h-11 break-words rounded-lg px-2 py-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-indigo sm:text-sm ${mode === item.value ? "bg-brand-indigo text-white shadow-soft" : "text-brand-slate hover:bg-white"}`}>
          {item.label}
        </button>)}
    </div>
    {mode === "local" && <form className="mx-auto mt-2 flex max-w-lg gap-2" onSubmit={event => {
      event.preventDefault()
      const input = new FormData(event.currentTarget).get("city")
      if (typeof input === "string" && input.trim()) choose("local", input.trim())
    }}>
      <input key={city} name="city" defaultValue={city} list="marketplace-cities" aria-label="Choose city" placeholder="Choose city" maxLength={100} required className="min-w-0 flex-1 rounded-lg border px-3 text-sm" />
      <datalist id="marketplace-cities">{cities.map(option => <option key={option} value={option} />)}</datalist>
      <button className="min-h-11 shrink-0 rounded-lg bg-brand-indigo px-3 text-sm font-bold text-white">Set city</button>
    </form>}
  </div>
}
