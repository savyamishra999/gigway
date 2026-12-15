"use client"

import { MediaImage } from "@/components/ui/media-image";

import MarketplaceModeSwitch from "@/components/marketplace/MarketplaceMode"
import SwitchRole from "@/components/onboarding/SwitchRole"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { ArrowLeft, Bell, BriefcaseBusiness, Building2, Compass, CirclePlus, Home, LifeBuoy, Menu, MessageSquare, Package, Plus, Search, Sparkles, UserRound, UsersRound, Wallet, Share2, X } from "lucide-react"
import { authenticatedRootDestination, loginHref } from "@/lib/auth/return-to"
import { ActivityBadge } from "@/components/notifications/ActivityProvider"
import { withDeadline } from "@/lib/async"
import { createClient } from "@/lib/supabase/client"
import { useAuthUi } from "@/components/layout/AuthUiProvider"
import type { Moment } from "@/lib/moments"
import { MomentHeader } from "@/components/moments/MomentExperience"
import { isIsolatedAuthScreen } from "@/lib/auth/isolated-screen"

const links = [
  { href: "/", label: "Home", icon: Home },
  { href: "/network", label: "Network", icon: Compass },
  { href: "/work", label: "Work", icon: Package },
  { href: "/partners", label: "Partners", icon: UsersRound },
]

const MOBILE_TABS = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/network", label: "Network", icon: UsersRound },
  { href: "/create", label: "Create", icon: Plus },
  { href: "/work", label: "Work", icon: BriefcaseBusiness },
  { href: "/profile", label: "Profile", icon: UserRound },
]

const MENU_ITEMS = [
  { href: "/dashboard/preferences", label: "Communication Preferences", icon: LifeBuoy },
  { href: "/workplaces", label: "My Workplaces", icon: Building2 },
  { href: "/saved", label: "Saved", icon: Package },
  { href: "/how-it-works", label: "How GigWay works", icon: LifeBuoy },
  { href: "/contact", label: "Help & Support", icon: LifeBuoy },
]

// Only standard creation routes select Create; work detail pages do not.
const CREATE_ROUTES = ["/create", "/social/create", "/jobs/new", "/projects/new", "/gigs/new"]
export function isMobileTabActive(pathname: string, href: string) {
  const within = (route: string) => pathname === route || pathname.startsWith(route + "/")
  const creating = CREATE_ROUTES.some(within)
  if (href === "/create") return creating
  if (creating) return false
  return within(href)
}

export default function ModernNavbar({ moment, scope, workspaceHref, workspaceNavigation }: { moment: Moment | null; scope?: "site" | "landing" | "auth" | "workspace" | "tools"; workspaceHref?: string; workspaceNavigation?: React.ReactNode }) {
  const supabase = createClient()
  const pathname = usePathname()
  const focusedGlimpsCreator = pathname === "/social/glimps/create"
  const adminExperience = pathname === "/admin" || pathname.startsWith("/admin/")
  const toolsScreen = pathname === "/tools" || pathname.startsWith("/tools/")
  const dashboardScreen = scope === "tools" || pathname === "/dashboard" || pathname.startsWith("/dashboard/")
  const router = useRouter()
  const { user, profile } = useAuthUi()
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [wallet, setWallet] = useState<{ owner: string; available: number; dashboard: string } | null>(null)
  const userId = user?.id
  const balance = wallet?.owner === userId ? wallet : null

  useEffect(() => {
    if (scope === "site" || !dashboardScreen || !userId) return
    const controller = new AbortController()
    const refresh = () => {
      fetch("/api/marketplace/wallet", { signal: controller.signal, cache: "no-store" })
        .then(response => response.ok ? response.json() : null)
        .then(data => {
          if (!controller.signal.aborted) setWallet(data ? { ...data, owner: userId } : null)
        }).catch(() => {})
    }
    refresh()
    window.addEventListener("gigway-wallet-updated", refresh)
    return () => {
      controller.abort()
      window.removeEventListener("gigway-wallet-updated", refresh)
    }
  }, [dashboardScreen, pathname, scope, userId])

  useEffect(() => {
    const rootDestination = scope !== "site" && authenticatedRootDestination(pathname, !!user)
    if (rootDestination) window.location.replace(rootDestination)
  }, [pathname, scope, user])
  const authHref = (join = false) => loginHref(pathname === "/login" ? undefined : pathname, join)
  const preserveLocation = (event: React.MouseEvent<HTMLAnchorElement>, join = false) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    router.push(loginHref(`${window.location.pathname}${window.location.search}${window.location.hash}`, join))
  }

  const homeHref = user ? "/home" : "/"
  const resolveHref = (href: string) => (href === "/" ? homeHref : href)
  const active = (href: string) => (href === "/" ? pathname === homeHref : pathname.startsWith(href))
  const initial = profile?.full_name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || "G"
  const avatar = profile?.avatar_url
    ? <MediaImage loading="eager" sizes="128px" width={40} height={40} decoding="async" src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
    : <span>{initial}</span>
  const logout = async () => {
    if (signingOut) return
    setSigningOut(true)
    setOpen(false)
    try {
      const { error } = await withDeadline(supabase.auth.signOut({ scope: "local" }))
      if (error) throw error
      // The provider handles SIGNED_OUT with one document replacement.
    } catch {
      // On failure, root rechecks cookies rather than asserting a false logout.
      window.location.replace("/")
    }
  }

  if (adminExperience || pathname === "/onboarding" || pathname.startsWith("/onboarding/")) return null
  if (scope === "site" && (dashboardScreen || toolsScreen || pathname === "/" || isIsolatedAuthScreen(pathname))) return null
  if (scope === "auth" || isIsolatedAuthScreen(pathname)) return (
    <header className="border-b border-brand-borderLight bg-white">
      <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4">
        <Link href="/"><Image src="/logo.png" alt="GigWay" width={108} height={36} /></Link>
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-indigo">← Back</Link>
      </div>
    </header>
  )

  if (scope === "landing" && user) return null
  if (scope === "landing" || (pathname === "/" && !user)) return (
    <header className="sticky top-0 z-50 border-b border-brand-borderLight bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
        <Link href="/"><Image src="/logo.png" alt="GigWay" width={108} height={36} className="h-auto w-20 sm:w-28" /></Link>
        <div className="flex items-center gap-2 sm:gap-4">
          <Link href={authHref()} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand-midnight">Log in</Link>
          <Link href="/signup" className="inline-flex min-h-11 items-center rounded-xl bg-brand-indigo px-3 text-sm font-bold text-white">Join GigWay</Link>
        </div>
      </div>
      <MarketplaceModeSwitch />
    </header>
  )

  const dashboardHref = workspaceHref || balance?.dashboard || "/dashboard"
  const dashboardTabs = [
    { href: dashboardHref, label: "Home", icon: Home },
    { href: dashboardHref + "#work", label: "Work / Gigs", icon: BriefcaseBusiness },
    { href: dashboardHref.endsWith("/gig-partner") ? dashboardHref + "?tab=links#work" : "/partners", label: "Share & Earn", icon: Share2 },
    { href: "/dashboard/wallet", label: "Wallet", icon: Wallet },
  ]
  return (
    <>
      <header className={`sticky top-0 z-50 border-b border-brand-borderLight bg-white/95 backdrop-blur-xl ${focusedGlimpsCreator ? "max-lg:hidden" : ""}`}>
        <div className={`mx-auto flex max-w-7xl items-center gap-1 px-3 sm:gap-4 sm:px-4 ${dashboardScreen ? "h-14" : "h-16"}`}>
          <Link prefetch={false} href="/" className="shrink-0">
            <Image src="/logo.png" alt="GigWay" width={120} height={40} className="h-auto w-16 sm:h-10 sm:w-auto" />
          </Link>
          {toolsScreen && workspaceHref && <Link href={workspaceHref} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1 text-xs font-bold text-indigo-700 sm:px-2 sm:text-sm">
            <ArrowLeft className="size-4" aria-hidden="true" />Back to Dashboard
          </Link>}
          {!dashboardScreen && <MomentHeader moment={moment} />}

          <nav className={dashboardScreen ? "hidden" : "hidden lg:flex items-center gap-1"}>
            {links.map(({ href, label }) => (
              <Link prefetch={false} key={href} href={resolveHref(href)}
                className={`rounded-lg px-3 py-2 text-body-sm font-semibold transition-colors ${
                  active(href) ? "bg-brand-indigo/10 text-brand-indigoDark" : "text-brand-slate hover:text-brand-midnight"
                }`}>
                {label}
              </Link>
            ))}
          </nav>

  {!dashboardScreen && <form onSubmit={(e) => { e.preventDefault(); const value = new FormData(e.currentTarget).get("q")?.toString().trim(); router.push(`/explore${value ? `?q=${encodeURIComponent(value)}` : ""}`) }} className="group hidden md:flex ml-auto max-w-xl flex-1 items-center gap-3 rounded-pill border-2 border-brand-indigo/20 bg-white px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,.04),0_0_0_1px_rgba(79,70,229,.04),0_10px_26px_-8px_rgba(79,70,229,.22),0_6px_18px_-10px_rgba(255,107,53,.15)] transition-all duration-200 hover:border-brand-indigo/35">
            <Search className="h-4 w-4 text-brand-indigo flex-shrink-0" />
            <input name="q" className="min-w-0 flex-1 bg-transparent text-body-sm font-medium text-brand-midnight outline-none placeholder:text-brand-slate" placeholder="Search people, Workplaces, jobs, projects or services..." />
            <button aria-label="Submit search" className="ml-auto flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-brand-indigo/10 text-brand-indigo transition-colors group-hover:bg-brand-indigo group-hover:text-white">
              <Search className="h-3.5 w-3.5" />
            </button>
          </form>}

          <div className={`ml-auto flex min-w-0 items-center gap-1 ${dashboardScreen ? "" : "md:ml-0"}`}>
            {!dashboardScreen && <Link prefetch={false} href="/explore" aria-label="Search"
              className="flex md:hidden rounded-full p-2 sm:p-2.5 text-brand-indigo bg-brand-indigo/10 hover:bg-brand-indigo/15">
              <Search className="h-5 w-5" />
            </Link>}
            {user ? (
              <>
                <SwitchRole key={user.id} userId={user.id} />
                {dashboardScreen && !toolsScreen && <Link href="/dashboard/wallet" className="min-w-0 rounded-full bg-emerald-50 px-2.5 py-1 text-center text-xs font-bold text-emerald-800">
                  <span className="block text-[10px]">Available</span>
                  <span className="block truncate">{balance ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(balance.available / 100) : "—"}</span>
                </Link>}
                {!dashboardScreen && <>
                <Link prefetch={false} aria-label="Create" href="/create" className="hidden sm:flex rounded-lg p-2.5 text-brand-coral hover:bg-brand-coral/10">
                  <CirclePlus className="h-5 w-5" />
                </Link>
                <Link prefetch={false} aria-label="Messages" href="/messages" className="relative rounded-lg p-2 sm:p-2.5 text-brand-slate hover:bg-slate-100 hover:text-brand-midnight">
                  <MessageSquare className="h-5 w-5" /><ActivityBadge kind="messages" />
                </Link>
                <Link prefetch={false} aria-label="Notifications" href="/notifications" className="relative rounded-lg p-2 sm:p-2.5 text-brand-slate hover:bg-slate-100 hover:text-brand-midnight">
                  <Bell className="h-5 w-5" /><ActivityBadge kind="notifications" />
                </Link>
                </>}
                <button onClick={() => setOpen(!open)} aria-label="Account menu" aria-expanded={open} aria-controls="account-menu"
                  className="h-8 w-8 shrink-0 overflow-hidden rounded-full sm:h-9 sm:w-9 bg-gradient-to-br from-brand-indigo to-brand-coral text-sm font-bold text-white">
                  {avatar}
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link prefetch={false} href={authHref()} onClick={event => preserveLocation(event)} className="hidden sm:block rounded-xl px-4 py-2 text-body-sm font-semibold text-brand-slate hover:text-brand-midnight">
                  Log in
                </Link>
                <Link prefetch={false} href={authHref(true)} onClick={event => preserveLocation(event, true)} className="rounded-xl bg-brand-indigo px-4 py-2 text-body-sm font-semibold text-white shadow-[0_4px_14px_-4px_rgba(79,70,229,.5)] hover:bg-brand-indigoDark hover:shadow-[0_6px_18px_-4px_rgba(79,70,229,.55)] transition-all">
                  Join GigWay
                </Link>
              </div>
            )}
            {!dashboardScreen && <button onClick={() => setOpen(!open)} className="lg:hidden rounded-lg p-1.5 sm:p-2 text-brand-slate" aria-label="Menu" aria-expanded={open} aria-controls="account-menu">
              {open ? <X /> : <Menu />}
            </button>}
          </div>
        </div>

        {!toolsScreen && <MarketplaceModeSwitch />}
        {workspaceNavigation}

        {open && (
          <div id="account-menu" className="max-h-[calc(100dvh-9rem)] overflow-y-auto border-t border-brand-borderLight bg-white px-4 py-3 lg:absolute lg:right-4 lg:top-14 lg:w-72 lg:rounded-xl lg:border lg:shadow-elevated">
            {user && (
              <div className="sticky -top-3 z-10 mb-2 flex items-center justify-between gap-3 border-b border-brand-borderLight bg-white py-2">
                <span className="min-w-0 truncate text-body-sm font-semibold text-brand-midnight">{profile?.full_name || "My account"}</span>
                <button type="button" onClick={logout} disabled={signingOut} className="min-h-11 shrink-0 rounded-lg px-4 py-2 text-body-sm font-semibold text-brand-coral hover:bg-brand-coral/5 disabled:opacity-60">
                  {signingOut ? "Signing out…" : "Log out"}
                </button>
              </div>
            )}
            {!dashboardScreen && <div className="lg:hidden grid gap-1 mb-2">
              {links.map(({ href, label }) => (
                <Link prefetch={false} key={href} href={resolveHref(href)} onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2 text-body-sm text-brand-midnight">
                  {label}
                </Link>
              ))}
            </div>}
            {user ? (
              <div className="lg:mt-0 mt-2 border-t border-brand-borderLight pt-2 lg:border-t-0 lg:pt-0">
                {profile?.username && <p className="truncate px-3 pb-2 text-caption text-brand-slate">@{profile.username}</p>}
                <Link prefetch={false} href={profile?.username ? `/u/${profile.username}` : "/profile/complete"} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-body-sm text-brand-slate hover:bg-slate-50 hover:text-brand-midnight">
                    {profile?.username ? "View my profile" : "Complete your profile"}
                </Link>
                {MENU_ITEMS.map(item => (
                  <Link prefetch={false} key={item.label} href={item.href} onClick={() => setOpen(false)}
                    className="block rounded-lg px-3 py-2 text-body-sm text-brand-slate hover:bg-slate-50 hover:text-brand-midnight">
                    {item.label}
                      {item.href === "/workplaces" && <span className="mt-1 block text-caption">Your company or organization page.</span>}
                  </Link>
                ))}
                <Link prefetch={false} href="/login?switch=1" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-body-sm text-brand-indigo hover:bg-brand-indigo/5">
                  Switch Google account
                </Link>
              </div>
            ) : (
              <Link prefetch={false} href={authHref()} onClick={event => { setOpen(false); preserveLocation(event) }} className="block rounded-lg px-3 py-2 text-body-sm font-semibold text-brand-indigo">
                Log in
              </Link>
            )}
          </div>
        )}
      </header>

      {user && dashboardScreen && <nav aria-label="Dashboard navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] text-center text-[10px] font-bold shadow-lg backdrop-blur lg:hidden">
        {dashboardTabs.map(({ href, label, icon: Icon }, index) =>
          <Link key={label} className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 ${(index === 0 && pathname === dashboardHref) || (index === 3 && pathname === href) ? "text-indigo-700" : "text-slate-600"}`} href={href}><Icon className="size-5" aria-hidden="true" />{label}</Link>)}
      </nav>}
      {user && !dashboardScreen && (
        <nav aria-label="Mobile navigation" data-mobile-navigation className={`fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-brand-borderLight bg-white px-1 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_-12px_rgba(15,23,42,.18)] lg:hidden ${focusedGlimpsCreator || adminExperience ? "hidden" : ""}`}>
          {MOBILE_TABS.map(item => {
            const Icon = item.icon
            const isActive = isMobileTabActive(pathname, item.href) || (item.href === "/profile" && !!profile?.username && pathname === "/u/" + profile.username)
            const isCreate = item.href === "/create"
            return (
              <Link prefetch={false} key={item.label} href={item.href}
                aria-label={item.label} aria-current={isActive ? "page" : undefined}
                className={`relative flex h-16 min-w-0 flex-col items-center justify-end gap-1 rounded-lg pb-1 text-[11px] leading-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-indigo focus-visible:ring-offset-2 ${isActive ? "font-bold text-brand-indigoDark" : "font-medium text-brand-slate"}`}>
                {isCreate ? (
                  <span data-mobile-create className={`absolute -top-4 grid h-14 w-14 place-items-center rounded-full border-4 border-white text-white shadow-[0_4px_14px_-4px_rgba(79,70,229,.55)] transition-colors ${isActive ? "bg-brand-indigoDark ring-2 ring-brand-indigo/30" : "bg-brand-indigo"}`}>
                    <Icon aria-hidden="true" className="h-7 w-7" strokeWidth={2.5} />
                  </span>
                ) : <Icon aria-hidden="true" className="h-6 w-6" strokeWidth={isActive ? 2.5 : 1.75} />}
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>
      )}
    </>
  )
}
