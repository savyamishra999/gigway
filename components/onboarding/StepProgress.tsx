"use client"

import { usePathname } from "next/navigation"
import Image from "next/image"

const steps = ["Profile", "Choose Role", "Role Setup"]

export default function StepProgress() {
  const pathname = usePathname()
  const active = pathname.startsWith("/onboarding/setup/") ? 2 : pathname === "/onboarding/select-role" ? 1 : 0
  return <header className="border-b border-brand-borderLight bg-white px-4 py-4 text-brand-midnight">
    <div className="mx-auto max-w-2xl">
      <Image src="/logo.png" alt="GigWay" width={108} height={36} />
      <ol aria-label="Onboarding steps" className="mt-4 grid grid-cols-3 gap-2 text-xs font-semibold sm:text-sm">
        {steps.map((step, index) => <li key={step} aria-current={index === active ? "step" : undefined}
          className={`border-t-2 pt-2 ${index <= active ? "border-brand-indigo text-brand-indigo" : "border-brand-borderLight text-brand-slate"}`}>
          <span className="block">Step {index + 1}</span>{step}
        </li>)}
      </ol>
    </div>
  </header>
}
