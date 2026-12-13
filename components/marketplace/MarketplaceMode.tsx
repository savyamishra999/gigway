"use client"

import { createContext, Suspense, useContext, useEffect, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

export type MarketplaceMode = "online" | "local"
const ModeContext = createContext<{ mode: MarketplaceMode; setMode: (mode: MarketplaceMode) => void }>({ mode: "online", setMode: () => {} })

export function useMarketplaceMode() { return useContext(ModeContext) }

function ModeFromUrl() {
  const params = useSearchParams()
  const { setMode } = useMarketplaceMode()
  const mode = params.get("mode")
  useEffect(() => {
    // Auth uses mode=join; it must never become a marketplace preference.
    if (mode === "online" || mode === "local") setMode(mode)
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
  const { mode, setMode } = useMarketplaceMode()
  const pathname = usePathname()
  const router = useRouter()
  // Keep auth and payment query parameters owned by their existing flows.
  if (/^\/(login|auth|onboarding|admin|payment|tools|profile|subscribe|buy-connects)(\/|$)/.test(pathname)) return null
  const choose = (next: MarketplaceMode) => {
    const url = new URL(window.location.href)
    url.searchParams.set("mode", next)
    setMode(next)
    router.push(`${url.pathname}${url.search}${url.hash}`, { scroll: false })
  }
  return <div className="border-t border-brand-borderLight px-2 py-2">
    <div role="group" aria-label="Marketplace mode" className="mx-auto grid max-w-lg grid-cols-2 gap-1 rounded-xl bg-brand-ivory p-1">
      {([{ value: "online", label: "🌐 Online Freelance" }, { value: "local", label: "📍 Local City Jobs" }] as const).map(item =>
        <button key={item.value} type="button" aria-pressed={mode === item.value} onClick={() => choose(item.value)}
          className={`min-h-11 rounded-lg px-2 py-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-indigo sm:text-sm ${mode === item.value ? "bg-brand-indigo text-white shadow-soft" : "text-brand-slate hover:bg-white"}`}>
          {item.label}
        </button>)}
    </div>
  </div>
}
