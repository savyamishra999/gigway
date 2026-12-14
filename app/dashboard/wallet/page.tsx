import WalletForm from "@/components/marketplace/WalletForm"
import { onboardingDb, setupViewer } from "@/lib/onboarding/server"
import { marketplaceSmokeService } from "@/lib/marketplace/payment"

export default async function WalletPage() {
  const { user } = await setupViewer()
  const db = onboardingDb()
  const smoke = marketplaceSmokeService()
  const smokeOrder = smoke ? await db.from("orders").select("id")
    .eq("service_id",smoke).eq("freelancer_id",user.id).eq("mode","live").eq("payment_status","paid").eq("work_status","approved")
    .limit(1).maybeSingle() : null
  const smokeEligible = !!smokeOrder?.data
  const [balance, profile, payouts] = await Promise.all([
    db.rpc("marketplace_wallet_balance",{p_owner:user.id}),
    db.from("profiles").select("upi_id,qr_code_url").eq("id",user.id).single(),
    db.from("payout_requests").select("id,amount_paise,status,utr_number").eq("user_id",user.id).order("created_at",{ascending:false}).limit(30),
  ])
  const rupees = (value:number) => "₹"+(Number(value)/100).toLocaleString("en-IN",{minimumFractionDigits:2})
  return <main className="mx-auto max-w-3xl space-y-5 break-words px-4 py-8">
    <h1 className="text-h2 font-extrabold">Wallet</h1>
    {balance.error ? <p role="alert">Balance is unavailable.</p> : <div className="grid grid-cols-2 gap-3">
      <div className="rounded-xl border p-4">On hold <b className="block">{rupees(balance.data?.hold ?? 0)}</b></div>
      <div className="rounded-xl border p-4">Available <b className="block">{rupees(balance.data?.available ?? 0)}</b></div>
    </div>}
    <WalletForm endpoint="/api/marketplace/wallet" label="Save payout details">
      <input type="hidden" name="operation" value="destination" />
      <label className="block">UPI ID<input name="upi" defaultValue={profile.data?.upi_id ?? ""} className="block w-full rounded-lg border p-2"/></label>
      <label className="block">QR image (PNG or JPEG)<input type="file" name="qr" accept="image/png,image/jpeg" className="block max-w-full"/></label>
      {profile.data?.qr_code_url && <p>A payout QR is on file.</p>}
    </WalletForm>
    <WalletForm endpoint="/api/marketplace/wallet" label="Request withdrawal">
      <input type="hidden" name="operation" value="withdraw" />
      <label className="block">Amount (₹, {smokeEligible ? "₹5–₹9 for the smoke test" : "minimum ₹200"})<input name="amount" type="number" min={smokeEligible ? 5 : 200} step="1" required className="block w-full rounded-lg border p-2 sm:max-w-64"/></label>
    </WalletForm>
    <ul className="space-y-2">{payouts.data?.map(item=><li key={item.id} className="rounded-xl border p-3">{rupees(item.amount_paise)} · {item.status}{item.utr_number && " · "+item.utr_number}</li>)}</ul>
  </main>
}
