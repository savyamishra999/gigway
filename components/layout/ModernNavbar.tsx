"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { MediaImage } from "@/components/ui/media-image"
import { BriefcaseBusiness, Home, Package, UserRound } from "lucide-react"
import MarketplaceModeSwitch from "@/components/marketplace/MarketplaceMode"
import SwitchRole from "@/components/onboarding/SwitchRole"
import { useAuthUi } from "@/components/layout/AuthUiProvider"
import { isIsolatedAuthScreen } from "@/lib/auth/isolated-screen"
import { withDeadline } from "@/lib/async"
import { createClient } from "@/lib/supabase/client"

const publicLinks = [{ href: "/work", label: "Work" }]
const careerTools = [
  { href: "/profile/gigcard", label: "GigCard" },
  { href: "/tools/verification", label: "Verified Badge" },
]
const menuLink = "block min-h-10 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
const formatBalance = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })

export default function ModernNavbar({ scope, workspaceHref, workspaceNavigation }: {
  scope?: "site" | "landing" | "auth" | "workspace" | "tools"
  workspaceHref?: string; workspaceNavigation?: React.ReactNode
}) {
  const pathname = usePathname()
  const { user, profile } = useAuthUi()
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [wallet, setWallet] = useState<{ owner: string; available: number; dashboard: string } | null>(null)
  const userId = user?.id
  const balance = wallet?.owner === userId ? wallet : null
  const workspace = /^\/(dashboard|tools)(\/|$)/.test(pathname)
  const isolated = isIsolatedAuthScreen(pathname)
  const hidden = /^\/(admin|onboarding)(\/|$)/.test(pathname) ||
    (scope === "site" && (workspace || pathname === "/" || isolated))

  useEffect(() => {
    if (hidden || isolated || !userId) return
    const controller = new AbortController()
    function refresh() {
      fetch("/api/marketplace/wallet", { signal: controller.signal, cache: "no-store" })
        .then(response => response.ok ? response.json() : null)
        .then(data => { if (!controller.signal.aborted) setWallet(data ? { ...data, owner: userId } : null) })
        .catch(() => {})
    }
    refresh()
    window.addEventListener("gigway-wallet-updated", refresh)
    return () => {
      controller.abort()
      window.removeEventListener("gigway-wallet-updated", refresh)
    }
  }, [hidden, isolated, pathname, userId])

  if (hidden) return null
  if (scope === "auth" || isolated) return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4">
        <Link href="/"><Image src="/logo.png" alt="GigWay" width={108} height={36} /></Link>
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-indigo-700">← Back</Link>
      </div>
    </header>
  )

  const dashboardHref = workspaceHref || balance?.dashboard || "/auth/post-login"
  const links = user
    ? [{ href: dashboardHref, label: "Dashboard" }, { href: "/work", label: "Work" }, { href: "/orders", label: "Orders / Chats" }]
    : publicLinks
  const close = () => setOpen(false)
  async function logout() {
    if (signingOut) return
    setSigningOut(true)
    close()
    try {
      const { error } = await withDeadline(createClient().auth.signOut({ scope: "local" }))
      if (error) throw error
    } catch {
      window.location.replace("/")
    }
  }

  return <>
  <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 text-slate-900 backdrop-blur-xl">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 px-3 sm:gap-x-5 sm:px-4">
      <Link href={user ? dashboardHref : "/"} aria-label="GigWay" className="my-2 shrink-0" prefetch={false}>
        <Image src="/logo.png" alt="GigWay" width={108} height={36} className="h-auto w-[70px] sm:w-28" />
      </Link>
      <nav aria-label={user ? "Main navigation" : "Public navigation"} className="order-last flex min-w-0 basis-full items-center gap-1 sm:order-none sm:basis-auto">
        {links.map(({ href, label }) => {
          const active = label === "Dashboard" ? /^\/dashboard(\/|$)/.test(pathname) : pathname === href || pathname.startsWith(href + "/")
          return <Link prefetch={false} key={label} href={href} onClick={close} aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold ${active ? "bg-indigo-50 text-indigo-800" : "text-slate-700 hover:bg-slate-100"}`}>{label}</Link>
        })}
      </nav>
      <div className="relative ml-auto flex min-h-14 min-w-0 items-center gap-1 sm:gap-2">
        {user ? <>
          <SwitchRole key={user.id} userId={user.id} />
          <Link href="/dashboard/wallet" onClick={close} className="min-w-0 rounded-full bg-emerald-50 px-2 py-1 text-center text-xs font-bold text-emerald-800">
            <span className="block text-[10px]">Available</span>
            <span className="block truncate">{balance ? formatBalance.format(balance.available / 100) : "—"}</span>
          </Link>
          <button type="button" onClick={() => setOpen(!open)} aria-label="Account menu" aria-expanded={open} aria-controls="account-menu"
            className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-indigo-700 text-sm font-bold text-white">
            {profile?.avatar_url ? <MediaImage src={profile.avatar_url} alt="" width={40} height={40} sizes="40px" className="size-full object-cover" />
              : profile?.full_name?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase() || "G"}
          </button>
          {open && <div id="account-menu" className="absolute right-0 top-full z-50 max-h-[75dvh] w-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
            <Link href="/profile" onClick={close} className={menuLink}>My Smart Card</Link>
            <Link href="/workplaces" onClick={close} className={menuLink}>My Company Page</Link>
            <details>
              <summary className={menuLink + " cursor-pointer"}>GigCard &amp; Career Tools</summary>
              <div className="ml-3 border-l border-slate-200 pl-2">
                {careerTools.map(tool => <Link key={tool.href} href={tool.href} onClick={close} className={menuLink}>{tool.label}</Link>)}
              </div>
            </details>
            <Link href="/saved" onClick={close} className={menuLink}>Saved</Link>
            <Link href="/settings" onClick={close} className={menuLink}>Settings</Link>
            <button type="button" onClick={logout} disabled={signingOut} className={menuLink + " w-full text-left text-red-700"}>Log out</button>
          </div>}
        </> : <>
          <Link href="/login" className="inline-flex min-h-10 items-center px-2 text-sm font-semibold text-slate-700">Log in</Link>
          <Link href="/login?mode=join" className="inline-flex min-h-10 items-center rounded-xl bg-indigo-700 px-3 text-sm font-bold text-white">Join Free</Link>
        </>}
      </div>
    </div>
    {user && /^\/dashboard\/(employer|freelancer|job-seeker|intern)(\/|$)/.test(pathname) &&
      <div className="mx-auto max-w-7xl px-3 pb-1 sm:px-4"><MarketplaceModeSwitch /></div>}
    {workspaceNavigation}
  </header>
  {user && <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] text-slate-800 md:hidden">
    {[
      { href: dashboardHref, label: "Dashboard", icon: Home },
      { href: "/work", label: "Work", icon: BriefcaseBusiness },
      { href: "/orders", label: "Orders", icon: Package },
      { href: "/profile", label: "Profile", icon: UserRound },
    ].map(({ href, label, icon: Icon }) => <Link key={label} href={href} className="flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-bold">
      <Icon aria-hidden="true" className="size-4" />{label}
    </Link>)}
  </nav>}
  </>
}
