import WalletForm from "@/components/marketplace/WalletForm"
import { onboardingDb, setupViewer } from "@/lib/onboarding/server"
import { marketplaceSmokeService } from "@/lib/marketplace/payment"
import { Clock3, CreditCard, Wallet } from "lucide-react"
import { IconTile, StatusBadge, rupees, surface } from "@/components/marketplace/WorkspaceUI"

export default async function WalletPage() {
  const { user } = await setupViewer()
  const db = onboardingDb()
  const smoke = marketplaceSmokeService()
  const smokeOrder = smoke ? await db.from("orders").select("id")
    .eq("service_id",smoke).eq("freelancer_id",user.id).eq("mode","live").eq("payment_status","paid").eq("work_status","approved")
    .limit(1).maybeSingle() : null
  const smokeEligible = !!smokeOrder?.data
  const [balance, profile, pricing, payouts] = await Promise.all([
    db.rpc("marketplace_wallet_balance",{p_owner:user.id}),
    db.from("profiles").select("upi_id,qr_code_url").eq("id",user.id).single(),
    db.from("marketplace_pricing").select("withdrawal_min_paise").eq("singleton", true).maybeSingle(),
    db.from("payout_requests").select("id,amount_paise,status,utr_number").eq("user_id",user.id).order("created_at",{ascending:false}).limit(30),
  ])
  const minimum = Number(pricing.data?.withdrawal_min_paise ?? 20000) / 100
  const money = (value: number) => rupees(Number(value) / 100)
  return <section className="min-h-screen bg-slate-50 px-3 pb-24 pt-4 text-slate-900 sm:px-6"><div className="mx-auto max-w-4xl space-y-4">
    <h1 className="text-xl font-bold">Wallet</h1>
    {balance.error ? <p role="alert">Balance is unavailable.</p> : <div className="grid grid-cols-2 gap-3 rounded-2xl bg-gradient-to-br from-indigo-700 to-slate-950 p-4 text-white shadow-sm">
      <div className="min-w-0 space-y-2"><Wallet className="size-5 text-indigo-200" aria-hidden="true" /><p className="text-sm text-indigo-100">Available balance</p><b className="block break-words text-xl">{money(balance.data?.available ?? 0)}</b></div>
      <div className="min-w-0 space-y-2 border-l border-white/20 pl-4"><Clock3 className="size-5 text-indigo-200" aria-hidden="true" /><p className="text-sm text-indigo-100">On hold</p><b className="block break-words text-xl">{money(balance.data?.hold ?? 0)}</b></div>
    </div>}
    <div className="grid gap-3 md:grid-cols-2">
    <WalletForm endpoint="/api/marketplace/wallet" label="Save payout details">
      <h2 className="flex items-center gap-2 font-bold"><IconTile icon={CreditCard} /> Payout details</h2>
      <input type="hidden" name="operation" value="destination" />
      <label className="block">UPI ID<input name="upi" defaultValue={profile.data?.upi_id ?? ""} className="block w-full rounded-lg border p-2"/></label>
      <label className="block">QR image (PNG or JPEG)<input type="file" name="qr" accept="image/png,image/jpeg" className="block max-w-full"/></label>
      {profile.data?.qr_code_url && <p>A payout QR is on file.</p>}
    </WalletForm>
    <WalletForm endpoint="/api/marketplace/wallet" label="Request withdrawal">
      <h2 className="flex items-center gap-2 font-bold"><IconTile icon={Wallet} tone={1} /> Withdraw funds</h2>
      <input type="hidden" name="operation" value="withdraw" />
      <label className="block">Amount (₹, {smokeEligible ? "₹5–₹9 for the smoke test" : "minimum INR " + minimum})<input name="amount" type="number" min={smokeEligible ? 5 : minimum} step="1" required className="block w-full rounded-lg border p-2 sm:max-w-64"/></label>
    </WalletForm>
    </div>
    <section className={`${surface} space-y-2`}><h2 className="font-bold">Withdrawal history</h2>
      {payouts.error ? <p role="alert">Withdrawals could not be loaded.</p> : !payouts.data.length ? <p className="text-sm text-slate-600">No withdrawals yet.</p> :
        <ul className="divide-y divide-slate-100">{payouts.data.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <div className="min-w-0 break-words"><strong>{money(item.amount_paise)}</strong>{item.utr_number && <p className="text-slate-600">UTR {item.utr_number}</p>}</div><StatusBadge value={item.status} />
        </li>)}</ul>}
    </section>
  </div></section>
}
