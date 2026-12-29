import { createServerClient } from "@supabase/ssr"
import { createClient as createServiceClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { boundedFetch, withDeadline } from "@/lib/async"
import { safeReturnTo } from "@/lib/auth/return-to"
import { withOnboardingIntent } from "@/lib/onboarding/entry"

const adminDb = createServiceClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { global: { fetch: boundedFetch } }
)

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get("code")
  const next = safeReturnTo(searchParams.get("next"), "")
  const intent = searchParams.get("intent")
  const returnQuery = next ? `next=${encodeURIComponent(next)}` : ""
  const destination = withOnboardingIntent("/auth/post-login" + (returnQuery ? "?" + returnQuery : ""), intent)
  const loginError = (error: string) => withOnboardingIntent(
    "/login?error=" + error + (searchParams.get("mode") === "join" ? "&mode=join" : "") + (returnQuery ? "&" + returnQuery : ""), intent)

  if (!code) {
    return NextResponse.redirect(origin + loginError("no_code"))
  }

  try {
  const cookieStore = await cookies()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { fetch: boundedFetch },
      cookies: {
        get(name: string) { return cookieStore.get(name)?.value },
        set(name: string, value: string, options: Record<string, unknown>) {
          cookieStore.set({ name, value, ...options })
        },
        remove(name: string, options: Record<string, unknown>) {
          cookieStore.set({ name, value: "", ...options })
        },
      },
    }
  )

  // Get user directly from the exchange — don't call getUser() separately
  const { data: { user }, error } = await withDeadline(supabase.auth.exchangeCodeForSession(code))

  if (error || !user) {
    console.error("[auth/callback] exchangeCodeForSession error:", error?.message)
    return NextResponse.redirect(origin + loginError("auth_failed"))
  }

  // Admin shortcut
  const adminEmails = (process.env.ADMIN_EMAILS || "tellitorg1@gmail.com")
    .split(",").map(e => e.trim().toLowerCase())
  if (adminEmails.includes((user.email ?? "").toLowerCase())) {
    return NextResponse.redirect(`${origin}/admin`)
  }

  // Existence is required for new-user setup/referrals; post-login alone checks completion.
  const { data: profile, error: profileError } = await adminDb
    .from("profiles")
    .select("id,full_name,email,avatar_url")
    .eq("id", user.id)
    .maybeSingle()

  if (profileError) return NextResponse.redirect(origin + loginError("profile_check_failed"))

  const metadata = user.user_metadata ?? {}
  const identity = {
    full_name: [metadata.full_name, metadata.name].find(value => typeof value === "string" && value.trim())?.trim().slice(0, 100),
    email: user.email,
    avatar_url: [metadata.avatar_url, metadata.picture].find(value => {
      if (typeof value !== "string") return false
      try {
        const photo = new URL(value)
        return photo.protocol === "https:" && photo.hostname.endsWith(".googleusercontent.com") && !photo.username && !photo.password
      } catch { return false }
    }),
  }
  if (!profile) {
    // New user — use service role so RLS cannot block this insert
    const { error: ensureError } = await adminDb.from("profiles").upsert({
      id:               user.id,
      email:            identity.email,
      full_name:        identity.full_name ?? null,
      avatar_url:       identity.avatar_url ?? null,
      profile_completed: false,
      user_roles:       [],
    }, { onConflict: "id", ignoreDuplicates: true })
    if (ensureError) {
      console.error("[auth/callback] profile ensure failed:", ensureError.code)
      return NextResponse.redirect(origin + loginError("profile_setup_failed"))
    }

    // Referral crediting is paused: the old arbitrary-UID balance RPC is now
    // server-only. Do not replace this with privileged non-atomic increments.
    if (cookieStore.get("gigway_ref")?.value) cookieStore.set({ name: "gigway_ref", value: "", maxAge: 0 })

    return NextResponse.redirect(origin + destination)
  }

  await Promise.all((Object.keys(identity) as Array<keyof typeof identity>).map(async key => {
    if (profile[key]?.trim() || !identity[key]) return
    let update = adminDb.from("profiles").update({ [key]: identity[key] }).eq("id", user.id)
    update = profile[key] == null ? update.is(key, null) : update.eq(key, profile[key])
    const { error: fillError } = await update
    if (fillError) console.error("[auth/callback] missing identity field could not be filled:", key, fillError.code)
  }))
  // Existing users also pass through the canonical identity/destination gate.
  return NextResponse.redirect(origin + destination)
  } catch {
    return NextResponse.redirect(origin + loginError("auth_unavailable"))
  }
}
