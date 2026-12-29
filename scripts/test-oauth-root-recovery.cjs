const assert = require("node:assert/strict")
const { NextRequest, NextResponse } = require("next/server")
const { moduleAt } = require("./test-makkhan-pass2.cjs")

const returnTo = moduleAt("lib/auth/return-to.ts", {}, { URL, URLSearchParams })
const { middleware } = moduleAt("middleware.ts", {
  "next/server": { NextRequest, NextResponse },
  "@supabase/ssr": { createServerClient() { throw Error("OAuth callback must run before session lookup") } },
  "@/lib/async": {},
  "@/lib/auth/return-to": returnTo,
  "@/lib/marketplace/partner-attribution": {},
}, { URL, Headers, process: { env: {} } })

async function run() {
  const response = await middleware(new NextRequest("https://www.gigway.in/?code=fixture&intent=employer&mode=join&extra=discard"))
  assert.equal(response.headers.get("location"), "https://www.gigway.in/auth/callback?code=fixture&intent=employer&mode=join")

  function withSessionError(error) {
    return moduleAt("middleware.ts", {
      "next/server": { NextRequest, NextResponse },
      "@supabase/ssr": { createServerClient: () => ({ auth: { getSession: async () => ({ error }) } }) },
      "@/lib/async": { withDeadline: promise => promise },
      "@/lib/auth/return-to": returnTo,
      "@/lib/marketplace/partner-attribution": { partnerRef: () => false, offerSlug: () => false },
    }, { URL, Headers, process: { env: {} } }).middleware
  }
  const expired = withSessionError({ code: "refresh_token_not_found" })
  const expiredDashboard = await expired(new NextRequest("https://www.gigway.in/dashboard/employer?tab=work"))
  assert.equal(expiredDashboard.headers.get("location"), "https://www.gigway.in/login?error=session_expired&next=%2Fdashboard%2Femployer%3Ftab%3Dwork")
  assert.equal((await expired(new NextRequest("https://www.gigway.in/"))).status, 200)
  const temporary = withSessionError({ code: "request_timeout" })
  assert.equal((await temporary(new NextRequest("https://www.gigway.in/jobs"))).status, 200)
  const temporaryDashboard = await temporary(new NextRequest("https://www.gigway.in/dashboard/employer"))
  assert.equal(temporaryDashboard.status, 503)
  assert.match(await temporaryDashboard.text(), /Retry/)

  for (const [pathname, user, expected] of [["/", { id: "fixture" }, ["/auth/post-login"]], ["/", null, []], ["/onboarding/profile", { id: "fixture" }, []]]) {
    const urls = []
    const effects = []
    const { default: Provider } = moduleAt("components/layout/AuthUiProvider.tsx", {
      react: { createContext: () => ({ Provider: "context" }), useContext() {}, useState: () => [{ user, profile: null }, () => {}], useEffect: effect => effects.push(effect), useRef: () => ({ current: null }) },
      "@/lib/supabase/client": { createClient: () => ({}) },
      "@/lib/auth/browser-ui": { observeAuthUi: () => () => {} },
      "@/lib/auth/return-to": returnTo,
    }, { window: { location: { pathname, replace: url => urls.push(url) } } })
    Provider({ children: null })
    effects.forEach(effect => effect())
    assert.deepEqual(urls, expected)
  }
  console.log("PASS OAuth root fallback and verified session recovery route through post-login.")
}
run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
