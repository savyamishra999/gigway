import { Input, SetupForm } from "@/components/onboarding/MarketplaceSetup"
import IndiaLocationSelect from "@/components/marketplace/IndiaLocationSelect"
import { indiaLocation, legacyIndiaLocation } from "@/lib/marketplace/india-location"
import { setupViewer } from "@/lib/onboarding/server"
import { opportunityReturn } from "@/lib/onboarding/opportunity-return"

export default async function ProfileStep({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { user, profile } = await setupViewer()
  return <>
    <h1 className="mb-4 text-xl font-bold">Set up your profile</h1>
    <SetupForm operation="profile" initialAvatar={profile?.avatar_url}>
      <input type="hidden" name="next" value={opportunityReturn((await searchParams).next)} />
      <Input label="Full name" name="full_name" autoComplete="name" defaultValue={profile?.full_name || user.user_metadata?.full_name || ""} />
      <Input label="Mobile number (10 digits)" name="mobile_number" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} autoComplete="tel-national" defaultValue={profile?.mobile_number || ""} />
      <Input label="Contact email" name="contact_email" type="email" maxLength={254} autoComplete="email" defaultValue={profile?.contact_email || user.email || ""} />
      <IndiaLocationSelect initial={indiaLocation(profile?.home_state, profile?.home_district) ?? legacyIndiaLocation(profile?.city)} />
    </SetupForm>
  </>
}
