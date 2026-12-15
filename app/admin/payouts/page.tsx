import { notFound } from "next/navigation"
import { adminViewer } from "@/lib/admin/access"
import { onboardingDb } from "@/lib/onboarding/server"
import WalletForm from "@/components/marketplace/WalletForm"

export default async function AdminPayouts() {
  if (!await adminViewer()) notFound()
  const db = onboardingDb()
  const [result, history] = await Promise.all([
    db.from("payout_requests").select("id,amount_paise,upi_id,qr_code_url,profiles:user_id(full_name)")
      .eq("status","pending").order("created_at").limit(50),
    db.from("payout_requests").select("id,amount_paise,utr_number,paid_at").eq("status","completed")
      .order("paid_at",{ascending:false}).limit(30),
  ])
  return <section className="min-w-0 space-y-4 break-words p-4 text-slate-900 sm:p-5"><h1 className="text-xl font-bold">Pending payouts</h1>
    <WalletForm endpoint="/api/admin/payouts" label="Release Eligible Holds Now">
      <input type="hidden" name="action" value="release-holds" />
    </WalletForm>
    {result.error ? <p role="alert">Could not load payouts.</p> : !result.data.length ? <p>No pending payouts.</p> : result.data.map(item=>{
      const profile=Array.isArray(item.profiles)?item.profiles[0]:item.profiles
      return <article key={item.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-bold">{profile?.full_name || "Member"} · ₹{(Number(item.amount_paise)/100).toLocaleString("en-IN")}</h2>
        {item.upi_id && <p>{item.upi_id}</p>}
        {item.qr_code_url && <a href={"/api/admin/payouts/"+item.id+"/qr"} target="_blank" rel="noreferrer"><img src={"/api/admin/payouts/"+item.id+"/qr"} alt="Open payout QR at full size" className="h-32 w-32 max-w-full object-contain"/></a>}
        <WalletForm endpoint="/api/admin/payouts" label="Mark Paid">
          <input type="hidden" name="id" value={item.id}/><input type="hidden" name="action" value="paid"/>
          <label className="block">UTR / transaction reference<input name="utr" required pattern="[A-Za-z0-9-]{6,64}" className="block w-full rounded-lg border bg-white p-2 text-black sm:max-w-sm"/></label>
        </WalletForm>
      </article>
    })}
    <h2 className="text-lg font-bold">Recent completed payouts</h2>
    {history.error ? <p role="alert">Could not load payout history.</p> : !history.data.length ? <p>No completed payouts.</p> : <ul className="space-y-2">
      {history.data.map(item => <li key={item.id} className="rounded-lg border border-slate-200 p-3">
        ₹{(Number(item.amount_paise) / 100).toLocaleString("en-IN")} · UTR {item.utr_number}
        {item.paid_at && <span className="block text-sm text-slate-600">{new Date(item.paid_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</span>}
      </li>)}
    </ul>}
  </section>
}
