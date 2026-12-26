const assert = require("node:assert/strict")
const { moduleAt } = require("./test-makkhan-pass2.cjs")
const roles = moduleAt("lib/onboarding/roles.ts", {})
const { setupDestination } = moduleAt("lib/onboarding/server.ts", {
  "server-only": {}, react: { cache: fn => fn }, "@supabase/supabase-js": {},
  "next/navigation": {}, "@/lib/auth/server": {}, "@/lib/async": {}, "@/lib/auth/return-to": {},
  "@/lib/roles": moduleAt("lib/roles.ts", {}), "./roles": roles,
})
let profile = {
  username: "testuser", mobile_number: "9999999999", home_state: "Delhi",
  home_district: "New Delhi", city: "New Delhi", unlocked_roles: [], account_track: "unassigned",
}
const writes = []
const { POST } = moduleAt("app/api/onboarding/route.ts", {
  "@/lib/auth/server": { getViewer: async () => ({ id: "fixture" }) },
  "@/lib/identity/username-server": {},
  "@/lib/onboarding/server": {
    readSetup: async () => profile,
    setupDestination,
    onboardingDb: () => ({
      from: () => ({
        update: fields => ({
          eq() { return this },
          select() { return this },
          async maybeSingle() {
            profile = { ...profile, ...fields }
            return { data: { id: "fixture" } }
          },
        }),
      }),
      rpc: async (name, args) => {
      assert.equal(name, "marketplace_set_role")
      writes.push(args)
      return { data: true }
    } }),
  },
  "@/lib/onboarding/roles": roles,
  "@/lib/onboarding/entry": moduleAt("lib/onboarding/entry.ts", { "./roles": roles }),
  "@/lib/onboarding/opportunity-return": { opportunityReturn: () => "", withOpportunity: path => path },
  "@/lib/marketplace/india-location": {},
  "node:crypto": require("node:crypto"),
}, { URL, Response })

function submit(fields) {
  const body = new FormData()
  for (const [name, value] of Object.entries(fields)) body.set(name, value)
  return POST(new Request("https://gigway.in/api/onboarding", {
    method: "POST", headers: { origin: "https://gigway.in" }, body,
  }))
}

async function run() {
  assert.equal(setupDestination(null), "/onboarding/profile")
  assert.equal(setupDestination(profile), "/onboarding/select-role")
  assert.equal(setupDestination({ account_track: "legacy", profile_completed: true, username: "legacy", user_roles: ["hire_talent"] }), "/dashboard")
  assert.equal(setupDestination({ onboarding_completed: true, active_role: "freelancer", unlocked_roles: ["freelancer"] }), "/dashboard/freelancer")
  for (const role of ["employer", "freelancer", "job_seeker", "intern"]) {
    const response = await submit({ operation: "start", role })
    assert.deepEqual(await response.json(), { next: "/onboarding/setup/" + role })
    assert.equal(setupDestination(profile), "/onboarding/setup/" + role)
    assert.deepEqual(profile.unlocked_roles, [])
  }
  assert.equal(writes.length, 0)
  assert.equal((await submit({ operation: "setup", role: "intern" })).status, 400)
  assert.equal(writes.length, 0)
  const saved = await submit({
    operation: "setup", role: "intern", qualification: "Graduate", experience: "Fresher",
    skills: "Excel, Sales, English", amount: "0", college: "City College",
  })
  assert.deepEqual(await saved.json(), { next: "/dashboard/intern" })
  assert.equal(writes[0].p_role, "intern")

  profile = { ...profile, account_track: "employer", unlocked_roles: ["employer"] }
  assert.equal((await submit({ operation: "start", role: "freelancer" })).status, 403)
  assert.deepEqual(await (await submit({ operation: "switch", role: "employer" })).json(), { next: "/dashboard/employer" })
  console.log("PASS role onboarding opens forms before activation, validates the submitted form, and preserves the Employer track lock.")
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
