import Link from "next/link"

export const metadata = { title: "GigPartners & Consultants — GigWay", description: "Share freelance services with your own margin or refer candidates for paid hiring deals." }

export default function PartnersPage() {
  return <main className="min-h-screen bg-brand-ivory px-4 py-12"><div className="mx-auto max-w-3xl">
    <p className="text-sm font-bold uppercase tracking-widest text-brand-indigo">GigPartners & Consultants</p>
    <h1 className="mt-3 text-h2 font-extrabold text-brand-midnight">Share services. Help businesses hire.</h1>
    <p className="mt-4 text-brand-slate">A new way for GigPartners, resellers and job consultants to connect customers with services and employers with talent.</p>
    <div className="mt-8 grid gap-4 sm:grid-cols-2">
      <section className="rounded-2xl border bg-white p-6"><h2 className="text-lg font-bold">GigPartner / Reseller</h2><p className="mt-3 text-brand-slate">Share freelance services with potential customers and help them find the right professional.</p></section>
      <section className="rounded-2xl border bg-white p-6"><h2 className="text-lg font-bold">Job Consultant</h2><p className="mt-3 text-brand-slate">Connect candidates with vacancies and help employers close hiring deals.</p></section>
    </div>
    <p className="mt-6 rounded-xl border border-brand-indigo/20 bg-white p-5 text-sm text-brand-slate">GigPartners keep the custom margin on an approved service order. GigPartners and consultants can also earn 75% of an eligible hiring fee. Available earnings can be withdrawn from your wallet.</p>
    <div className="mt-6 flex flex-wrap gap-4"><Link href="/onboarding/setup/gig_partner" className="rounded-xl bg-brand-indigo px-5 py-3 font-bold text-white">Continue as GigPartner</Link><Link href="/onboarding/setup/consultant" className="rounded-xl border px-5 py-3 font-bold text-brand-indigo">Continue as consultant</Link></div>
  </div></main>
}
