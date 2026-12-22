import { onboardingIntent } from "@/lib/onboarding/entry"
import Link from "next/link"
import { Input, SetupForm } from "@/components/onboarding/MarketplaceSetup"
import IndiaLocationSelect from "@/components/marketplace/IndiaLocationSelect"
import { indiaLocation, legacyIndiaLocation } from "@/lib/marketplace/india-location"
import { setupViewer } from "@/lib/onboarding/server"
import { opportunityReturn } from "@/lib/onboarding/opportunity-return"

export default async function ProfileStep({ searchParams }: { searchParams: Promise<{ next?: string; intent?: string }> }) {
  const { user, profile } = await setupViewer()
  const query = await searchParams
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
    <h1 className="mb-4 text-xl font-bold">Set up your profile</h1>
    <p className="mb-4 text-sm text-slate-600">Use one profile across GigWay. Your mobile number and sign-in email stay off your public profile.</p>
    <SetupForm submitLabel="Save profile and continue" operation="profile" initialAvatar={profile?.avatar_url} googleAvatar={googleAvatar}>
      <input type="hidden" name="next" value={opportunityReturn(query.next)} />
      <Input label="Full name" name="full_name" autoComplete="name" defaultValue={profile?.full_name || user.user_metadata?.full_name || ""} />
      <input type="hidden" name="intent" value={onboardingIntent(query.intent) ?? ""} />
      {!profile?.username && <Input label="Public username (optional)" name="username" autoComplete="username" minLength={3} maxLength={30} required={false} />}
      <Input label="Mobile number (10 digits)" name="mobile_number" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} autoComplete="tel-national" defaultValue={profile?.mobile_number || ""} />
      <IndiaLocationSelect initial={indiaLocation(profile?.home_state, profile?.home_district) ?? legacyIndiaLocation(profile?.city)} />
    </SetupForm>
    <Link href="/work" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-indigo-700">Skip for now and browse work</Link>
  </>
}
