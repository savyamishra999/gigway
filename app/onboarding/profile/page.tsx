import { City, Input, SetupForm } from "@/components/onboarding/MarketplaceSetup"
import { setupViewer } from "@/lib/onboarding/server"

export default async function ProfileStep() {
  const { user, profile } = await setupViewer()
  return <>
    <h1 className="mb-5 text-h2 font-extrabold">Set up your profile</h1>
    <SetupForm operation="profile">
      <Input label="Full name" name="full_name" autoComplete="name" defaultValue={profile?.full_name || user.user_metadata?.full_name || ""} />
      <Input label="Mobile number (10 digits)" name="mobile_number" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} autoComplete="tel-national" defaultValue={profile?.mobile_number || ""} />
      <Input label="Contact email" name="contact_email" type="email" maxLength={254} autoComplete="email" defaultValue={profile?.contact_email || user.email || ""} />
      <City label="City" name="city" initial={profile?.city || ""} />
    </SetupForm>
  </>
}
