import Link from "next/link"
import { Input, SetupForm } from "@/components/onboarding/MarketplaceSetup"
import IndiaLocationSelect from "@/components/marketplace/IndiaLocationSelect"
import { indiaLocation, legacyIndiaLocation } from "@/lib/marketplace/india-location"
import { setupViewer } from "@/lib/onboarding/server"
import { opportunityReturn } from "@/lib/onboarding/opportunity-return"

export default async function ProfileStep({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { user, profile } = await setupViewer()
  let googleAvatar: string | undefined
  const source = user.user_metadata?.avatar_url ?? user.user_metadata?.picture
  if (!profile?.avatar_url && typeof source === "string") {
    try {
      const url = new URL(source)
      if (url.protocol === "https:" && url.hostname.endsWith(".googleusercontent.com")) googleAvatar = url.href
    } catch {
      // The photo is optional.
    }
  }
  return <>
    <h1 className="mb-4 text-xl font-bold">Quick Setup</h1>
    <SetupForm operation="profile" initialAvatar={profile?.avatar_url} googleAvatar={googleAvatar}>
      <input type="hidden" name="next" value={opportunityReturn((await searchParams).next)} />
      <Input label="Full name" name="full_name" autoComplete="name" defaultValue={profile?.full_name || user.user_metadata?.full_name || ""} />
      <Input label="Mobile number (10 digits)" name="mobile_number" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} autoComplete="tel-national" defaultValue={profile?.mobile_number || ""} />
      <IndiaLocationSelect initial={indiaLocation(profile?.home_state, profile?.home_district) ?? legacyIndiaLocation(profile?.city)} />
    </SetupForm>
    <Link href="/work" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-indigo-700">Skip for now and browse work</Link>
  </>
}
