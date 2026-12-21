import WalletForm from "@/components/marketplace/WalletForm"
import IndiaLocationSelect from "@/components/marketplace/IndiaLocationSelect"
import SwitchRole from "@/components/onboarding/SwitchRole"
import { indiaLocation, legacyIndiaLocation } from "@/lib/marketplace/india-location"
import { onboardingDb, setupViewer } from "@/lib/onboarding/server"

export default async function SettingsPage() {
  const { user, profile } = await setupViewer()
  const { data, error } = await onboardingDb().from("profiles")
    .select("allow_recruiter_unlock,direct_contact_consent_at,upi_id,qr_code_url").eq("id", user.id).single()
  if (error) throw new Error("Settings could not be loaded.")
  const location = indiaLocation(profile?.home_state, profile?.home_district) ?? legacyIndiaLocation(profile?.city)

  return <section className="min-h-screen bg-slate-50 px-4 py-6 pb-28 text-slate-900">
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-xl font-bold">Settings</h1>
      <WalletForm endpoint="/api/onboarding" label="Save account and location">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold">Account &amp; Location</h2><SwitchRole userId={user.id} />
        </div>
        <input type="hidden" name="operation" value="location" />
        <label className="block text-sm font-semibold">Mobile number
          <input name="mobile_number" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required
            defaultValue={profile?.mobile_number ?? ""} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900" />
        </label>
        <IndiaLocationSelect initial={location} />
      </WalletForm>
      <WalletForm endpoint="/api/marketplace/consent" label="Save privacy choice">
        <h2 className="font-bold">Privacy</h2>
        <input type="hidden" name="operation" value="direct-contact-sharing" />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="enabled" value="yes" defaultChecked={Boolean(data.allow_recruiter_unlock && data.direct_contact_consent_at)} />
          Allow verified hirers to unlock my contact details.
        </label>
      </WalletForm>
      <WalletForm endpoint="/api/marketplace/wallet" label="Save payout details">
        <h2 className="font-bold">Payout Details</h2>
        <input type="hidden" name="operation" value="destination" />
        <label className="block text-sm font-semibold">UPI ID
          <input name="upi" defaultValue={data.upi_id ?? ""} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900" />
        </label>
        <label className="block text-sm font-semibold">PhonePe or GPay QR image
          <input type="file" name="qr" accept="image/png,image/jpeg" className="mt-1 block max-w-full" />
        </label>
        {data.qr_code_url && <p className="text-sm text-slate-600">A payout QR is on file.</p>}
      </WalletForm>
    </div>
  </section>
}
