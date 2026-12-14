import Link from "next/link"
const cards=[
 {name:"Resume Report",price:"₹49",period:"one saved report",text:"Start with a free score. Unlock the full review and PDF.",href:"/tools/resume-analyzer",cta:"Check my resume"},
 {name:"GigWay Pro",price:"₹149",period:"30 days · no auto-renewal",text:"One pitch free. Upgrade for unlimited job-tailored pitches and cover letters.",href:"/tools/pitch",cta:"Try my first pitch"},
 {name:"Verified Professional",price:"₹299",period:"365 days after activation",text:"Apply for professional work review. Pay only after approval.",href:"/tools/verification",cta:"Request review"}
]
export default function HomePricing() {
  return <section className="border-y border-brand-borderLight bg-brand-ivory py-12 sm:py-20">
    <div className="mx-auto max-w-7xl px-4 sm:px-6">
      <h2 className="text-h2 font-extrabold text-brand-midnight">Free to join. Optional paid tools.</h2>
      <p className="mt-3 max-w-2xl text-brand-slate">Create a profile for free. GigWay charges 10% of the service base price and retains 25% of an eligible referral hiring fee.</p>
      <div className="mt-7 grid gap-4 md:grid-cols-3">
        {cards.map(card => <article key={card.href} className="flex min-w-0 flex-col rounded-2xl border border-brand-borderLight bg-white p-5 shadow-soft sm:p-6">
          <h3 className="text-lg font-bold text-brand-midnight">{card.name}</h3>
          <p className="mt-4 text-3xl font-extrabold text-brand-indigo">{card.price}</p>
          <p className="mt-1 text-sm text-brand-slate">{card.period}</p>
          <p className="my-5 text-sm leading-6 text-brand-slate">{card.text}</p>
          <Link href={card.href} className="mt-auto rounded-xl border border-brand-indigo px-4 py-3 text-center text-sm font-bold text-brand-indigo hover:bg-indigo-50">{card.cta}</Link>
        </article>)}
      </div>
    </div>
  </section>
}
