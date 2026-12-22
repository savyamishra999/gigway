"use client"

import { usePathname, useSearchParams } from "next/navigation"
import Image from "next/image"
import Link from "next/link"
import { Check } from "lucide-react"

import { withOnboardingIntent } from "@/lib/onboarding/entry"
import { withOpportunity } from "@/lib/onboarding/opportunity-return"

const steps = ["Profile", "Choose Role", "Role Setup"]

export default function StepProgress() {
  const pathname = usePathname()
  const active = pathname.startsWith("/onboarding/setup/") ? 2 : pathname === "/onboarding/select-role" ? 1 : 0
  const query = useSearchParams()
  const back = active === 2 ? "/onboarding/select-role" : "/onboarding/profile"
  const href = active === 0 ? "/work" : withOnboardingIntent(withOpportunity(back, query.get("next")), query.get("intent"))
  return <header className="border-b border-slate-200 bg-white px-4 py-3 text-slate-900">
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between gap-3">
        <Image src="/logo.png" alt="GigWay" width={108} height={36} />
        <Link href={href}
          className="text-sm font-bold text-indigo-700">&#8592; Back</Link>
      </div>
      <ol aria-label="Onboarding steps" className="mt-3 grid grid-cols-3 gap-2 text-xs font-semibold sm:text-sm">
        {steps.map((step, index) => <li key={step} aria-current={index === active ? "step" : undefined}
          className={`flex min-w-0 items-center gap-1.5 rounded-xl px-1.5 py-2 sm:gap-2 sm:px-3 ${index === active ? "bg-indigo-50 text-indigo-800" : "text-slate-600"}`}>
          <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs ${index < active ? "bg-emerald-100 text-emerald-800" : index === active ? "bg-indigo-600 text-white" : "bg-slate-100"}`}>{index < active ? <Check className="size-3.5" aria-label="Complete" /> : index + 1}</span>{step}
        </li>)}
      </ol>
    </div>
  </header>
}
