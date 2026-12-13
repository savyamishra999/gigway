import Link from "next/link"

export const metadata = { title: "GigPartners & Consultants — GigWay", description: "Explore GigWay's upcoming service-sharing and hiring partner journeys." }

export default function PartnersPage() {
  return <main className="min-h-screen bg-brand-ivory px-4 py-12"><div className="mx-auto max-w-3xl">
    <p className="text-sm font-bold uppercase tracking-widest text-brand-indigo">GigPartners & Consultants</p>
    <h1 className="mt-3 text-h2 font-extrabold text-brand-midnight">Share services. Help businesses hire.</h1>
    <p className="mt-4 text-brand-slate">A new way for GigPartners, resellers and job consultants to connect customers with services and employers with talent.</p>
    <div className="mt-8 grid gap-4 sm:grid-cols-2">
      <section className="rounded-2xl border bg-white p-6"><h2 className="text-lg font-bold">GigPartner / Reseller</h2><p className="mt-3 text-brand-slate">Share freelance services with potential customers and help them find the right professional.</p></section>
      <section className="rounded-2xl border bg-white p-6"><h2 className="text-lg font-bold">Job Consultant</h2><p className="mt-3 text-brand-slate">Connect candidates with vacancies and help employers close hiring deals.</p></section>
    </div>
    <p className="mt-6 rounded-xl border border-brand-indigo/20 bg-white p-5 text-sm text-brand-slate">Partner enrollment, commission tracking and payouts are coming soon. Commission rates and eligibility will be published before enrollment opens.</p>
    <div className="mt-6 flex flex-wrap gap-4"><Link href="/gigs" className="rounded-xl bg-brand-indigo px-5 py-3 font-bold text-white">Explore services</Link><Link href="/jobs" className="rounded-xl border px-5 py-3 font-bold text-brand-indigo">Explore jobs</Link></div>
  </div></main>
}
