import { Suspense } from "react"
import StepProgress from "@/components/onboarding/StepProgress"

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-slate-50"><Suspense><StepProgress /></Suspense><section className="px-3 py-4 text-slate-900 sm:px-6 sm:py-8">
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">{children}</div>
  </section></div>
}
