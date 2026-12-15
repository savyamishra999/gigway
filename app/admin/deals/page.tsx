import Link from "next/link"
import { notFound } from "next/navigation"
import { adminViewer } from "@/lib/admin/access"
import { onboardingDb } from "@/lib/onboarding/server"
import WalletForm from "@/components/marketplace/WalletForm"

const money = (paise: number) => (Number(paise) / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" })
const card = "min-w-0 space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm break-words"

export default async function AdminDeals() {
  if (!await adminViewer()) notFound()
  const db = onboardingDb()
  const [orders, hires] = await Promise.all([
    db.from("orders").select("id,service_id,total_paise,platform_fee_paise,margin_paise,payment_status,work_status,mode")
      .eq("mode", "live").order("created_at", { ascending: false }).limit(50),
    db.from("marketplace_hiring_orders").select("id,application_id,amount_paise,platform_fee_paise,status,job_applications(job_id,joined_at)")
      .eq("mode", "live").order("created_at", { ascending: false }).limit(50),
  ])
  const keys = (hires.data ?? []).map(order => "hiring:" + order.id)
  const ledger = keys.length ? await db.from("wallet_ledger").select("source_key,state,release_at,disputed_at").in("source_key", keys) : { data: [], error: null }
  const holds = new Map(ledger.data?.map(row => [row.source_key, row]))
  return <section className="mx-auto max-w-6xl space-y-6 p-4 text-slate-900 sm:p-6">
    <h1 className="text-xl font-bold">Service orders and hiring deals</h1>
    <Link href="/admin/payouts" className="inline-block font-semibold text-indigo-700 underline">Payout queue and hold release</Link>
    <div className="grid min-w-0 gap-6 xl:grid-cols-2">
      <section className="min-w-0 space-y-3">
        <h2 className="text-xl font-bold">Recent service orders</h2>
        {orders.error ? <p role="alert">Service orders could not be loaded.</p> : !orders.data.length ? <p>No live service orders yet.</p> : orders.data.map(order => <article key={order.id} className={card}>
          <Link href={"/gigs/" + order.service_id} className="font-semibold text-indigo-700 underline">Service listing</Link>
          <p>{money(order.total_paise)} · {order.payment_status} · {order.work_status?.replaceAll("_", " ") || "Awaiting payment"}</p>
          <p className="text-sm text-slate-600">Platform {money(order.platform_fee_paise)} · Partner margin {money(order.margin_paise)}</p>
          {order.payment_status === "paid" && ["delivered", "disputed"].includes(order.work_status) && <WalletForm endpoint="/api/admin/payouts" label={order.work_status === "disputed" ? "Resolve dispute" : "Open dispute"}>
            <input type="hidden" name="id" value={order.id} />
            <input type="hidden" name="action" value={order.work_status === "disputed" ? "resolve-service-dispute" : "open-service-dispute"} />
          </WalletForm>}
          <p className="text-xs text-slate-600">{order.id}</p>
        </article>)}
      </section>
      <section className="min-w-0 space-y-3">
        <h2 className="text-xl font-bold">Recent hiring deals</h2>
        {hires.error || ledger.error ? <p role="alert">Hiring deals could not be loaded.</p> : !hires.data?.length ? <p>No live hiring deals yet.</p> : hires.data.map(order => {
          const application = Array.isArray(order.job_applications) ? order.job_applications[0] : order.job_applications
          const hold = holds.get("hiring:" + order.id)
          return <article key={order.id} className={card}>
            {application && <Link href={"/jobs/" + application.job_id} className="font-semibold text-indigo-700 underline">Job listing</Link>}
            <p>{money(order.amount_paise)} · {order.status} · {hold?.state || "No wallet credit"}</p>
            <p className="text-sm text-slate-600">Platform {money(order.platform_fee_paise)} · Referrer {money(order.amount_paise - order.platform_fee_paise)}</p>
            {hold?.release_at && <p className="text-sm">Eligible from {new Date(hold.release_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>}
            {hold?.disputed_at && <p className="text-sm font-semibold text-amber-800">Dispute open</p>}
            {hold?.state === "hold" && <WalletForm endpoint="/api/admin/payouts" label={hold.disputed_at ? "Resolve dispute" : "Open dispute"}>
              <input type="hidden" name="id" value={order.id} />
              <input type="hidden" name="action" value={hold.disputed_at ? "resolve-hiring-dispute" : "open-hiring-dispute"} />
            </WalletForm>}
            <p className="text-xs text-slate-600">{order.id}</p>
          </article>
        })}
      </section>
    </div>
  </section>
}
