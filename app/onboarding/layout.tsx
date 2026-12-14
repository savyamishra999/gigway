import StepProgress from "@/components/onboarding/StepProgress"

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-brand-ivory"><StepProgress /><section className="px-4 py-8 text-brand-midnight sm:py-12">
    <div className="mx-auto max-w-2xl rounded-2xl border border-brand-borderLight bg-white p-5 shadow-soft sm:p-8">{children}</div>
  </section></div>
}
