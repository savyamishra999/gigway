import Link from "next/link"
const cards=[
 {name:"Blue Tick",price:"₹199 Talent / ₹499 Company",period:"365 days after approval",text:"Submit proof and pay to request review. Reupload rejected proof at no extra charge.",href:"/tools/verification",cta:"Request review"}
]
export default function HomePricing() {
  return <section className="border-y border-slate-200 bg-slate-50 py-8 sm:py-12">
    <div className="mx-auto max-w-7xl px-4 sm:px-6">
      <h2 className="text-xl font-bold sm:text-2xl text-brand-midnight">Free to join</h2>
      <p className="mt-3 max-w-2xl text-brand-slate">Create a profile for free. GigWay charges 10% of the service base price.</p>
      <div className="mt-7 grid gap-4 sm:max-w-lg">
        {cards.map(card => <article key={card.href} className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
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
