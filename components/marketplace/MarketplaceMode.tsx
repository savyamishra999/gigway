"use client"

import { createContext, Suspense, useContext, useEffect, useRef, useState } from "react"
import { Globe2, MapPin, Pencil, X } from "lucide-react"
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
  const sheet = useRef<HTMLDialogElement>(null)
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
  const option = "flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors focus-visible:outline-indigo-600 sm:text-sm"
  return <div className="flex h-12 items-center justify-center bg-white/95 px-3">
    <div role="group" aria-label="Marketplace mode" className="flex max-w-full items-center rounded-full bg-slate-100 p-0.5">
      <button type="button" aria-pressed={mode === "online"} onClick={() => choose("online")}
        className={`${option} shrink-0 ${mode === "online" ? "bg-indigo-600 text-white" : "text-slate-700 hover:bg-white"}`}>
        <Globe2 className="size-4" aria-hidden="true" />{pathname.startsWith("/dashboard") ? "Online" : "Online Freelance"}
      </button>
      <button type="button" aria-haspopup="dialog" aria-pressed={mode === "local"} onClick={() => sheet.current?.showModal()}
        className={`${option} min-w-0 ${mode === "local" ? "bg-indigo-600 text-white" : "text-slate-700 hover:bg-white"}`}>
        <MapPin className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{location ? location.district + ", " + location.state : "Local City"}</span>
        <Pencil className="size-3 shrink-0" aria-hidden="true" />
      </button>
    </div>
    <dialog ref={sheet} aria-labelledby="marketplace-location-title" className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-slate-900 shadow-xl backdrop:bg-slate-950/50 sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg sm:rounded-3xl sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 id="marketplace-location-title" className="text-xl font-bold">Choose your location</h2>
        <button type="button" autoFocus aria-label="Close location picker" onClick={() => sheet.current?.close()} className="grid size-11 shrink-0 place-items-center rounded-full bg-slate-100"><X className="size-5" /></button>
      </div>
      <form className="space-y-4" onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const selected = indiaLocation(fields.get("state"), fields.get("district"))
      if (selected) {
        choose("local", selected)
        sheet.current?.close()
      }
    }}>
      <IndiaLocationSelect key={location ? location.state + "/" + location.district : ""} initial={location} />
      <button className="min-h-11 w-full rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white">Apply location</button>
      </form>
    </dialog>
  </div>
}
