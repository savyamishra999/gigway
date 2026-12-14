"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"

const FAQS = [
  { q: "Is GigWay free to join?", a: "Basic profile creation is free. Platform commissions apply on completed service orders and hiring deals. You can book services directly. Employers pay an agreed hiring fee after a referred candidate joins." },
  { q: "Are career tools included in marketplace commissions?", a: "No. GigCard, Resume Report, Pitch Pro and Verified Professional are separate optional purchases." },
  { q: "Does Pitch Pro renew automatically?", a: "No. The ₹149 pitch pass provides 30 days of access without automatic renewal." },
  { q: "How long does the professional badge last?", a: "After work-evidence approval and ₹299 activation, the badge lasts 365 days. It does not guarantee jobs or earnings." },
  { q: "Can I book or apply through the new buttons?", a: "The new booking and application dialogs are previews. They do not create orders, submit applications or collect payments yet." },
]

export default function PricingFAQ() {
  const [open, setOpen] = useState<number | null>(null)

  return (
    <div className="space-y-3">
      {FAQS.map((faq, i) => (
        <div
          key={i}
          className="bg-[#1E293B] border border-[#334155] rounded-xl overflow-hidden"
        >
          <button
            type="button"
            aria-expanded={open === i}
            aria-controls={`pricing-faq-${i}`}
            onClick={() => setOpen(open === i ? null : i)}
            className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left"
          >
            <span className="text-white font-medium text-sm">{faq.q}</span>
            <ChevronDown
              className={`h-4 w-4 text-[#6B7280] flex-shrink-0 transition-transform duration-200 ${
                open === i ? "rotate-180" : ""
              }`}
            />
          </button>
          {open === i && (
            <div id={`pricing-faq-${i}`} className="px-5 pb-4">
              <p className="text-[#94A3B8] text-sm leading-relaxed">{faq.a}</p>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
