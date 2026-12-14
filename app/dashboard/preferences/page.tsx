import { onboardingDb, setupViewer } from "@/lib/onboarding/server"
import WalletForm from "@/components/marketplace/WalletForm"

export default async function CommunicationPreferences() {
  const { user } = await setupViewer()
  const { data, error } = await onboardingDb().from("profiles").select("whatsapp_outreach_opt_in_at").eq("id", user.id).single()
  const optedIn = Boolean(data?.whatsapp_outreach_opt_in_at)
  return <section className="mx-auto max-w-xl space-y-4 px-4 py-8">
    <h1 className="text-h2 font-bold">Communication preferences</h1>
    <p>Choose whether GigWay can send marketplace announcements and offers to your saved mobile number on WhatsApp.</p>
    {error ? <p role="alert">Your preference could not be loaded.</p> : <WalletForm endpoint="/api/marketplace/outreach" label={optedIn ? "Turn off WhatsApp updates" : "Opt in to WhatsApp updates"}>
      <input type="hidden" name="choice" value={optedIn ? "opt-out" : "opt-in"} />
      <p>WhatsApp updates are {optedIn ? "on" : "off"}.</p>
    </WalletForm>}
  </section>
}
