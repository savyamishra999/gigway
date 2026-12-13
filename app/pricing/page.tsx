import Link from "next/link"
import HomePricing from "@/components/home/HomePricing"
import PricingFAQ from "@/components/pricing/PricingFAQ"

export const metadata = { title: "Pricing — GigWay", description: "Free basic profiles, commissions on completed service orders and hiring deals, and optional career tools." }

export default function PricingPage() {
  return <main className="min-h-screen bg-brand-ivory">
    <div className="mx-auto max-w-3xl px-4 pt-12 text-center"><h1 className="text-h1 font-extrabold text-brand-midnight">Marketplace pricing</h1><p className="mt-4 text-brand-slate">Create your basic profile for free. Platform commissions apply on completed service orders and hiring deals. Rates will be shown before confirmation when booking and hiring checkout open.</p></div>
    <HomePricing />
    <section className="mx-auto max-w-3xl px-4 py-8"><h2 className="text-xl font-bold text-brand-midnight">GigCard</h2><p className="mt-3 text-brand-slate">₹99 per saved card, including official exports and repeat downloads of that card.</p><Link href="/profile/gigcard" className="mt-3 inline-flex min-h-11 items-center font-bold text-brand-indigo">Open GigCard Studio</Link></section>
    <section className="mx-auto max-w-3xl px-4 py-8"><h2 className="mb-5 text-xl font-bold text-brand-midnight">Frequently asked questions</h2><PricingFAQ /></section>
  </main>
}
