const assert = require("node:assert/strict")
const fs = require("node:fs")
const ts = require("typescript")
const { webcrypto } = require("node:crypto")

const source = fs.readFileSync("lib/marketplace/partner-attribution.ts", "utf8")
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const functions = {}
const testEnv = { env: { SUPABASE_SERVICE_ROLE_KEY: "fixture-signing-key" } }
new Function("exports", "process", "crypto", compiled)(functions, testEnv, webcrypto)

async function main() {
  const start = Date.UTC(2026, 11, 15, 0, 0)
  const actualNow = Date.now
  const paths = [
    ["/checkout/partner/" + "a".repeat(24), "a".repeat(24)],
    ["/jobs/123e4567-e89b-42d3-a456-426614174000", "b".repeat(24)],
    ["/jobs/123e4567-e89b-42d3-a456-426614174001", "c".repeat(24)],
    ["/talent/freelancer/123e4567-e89b-42d3-a456-426614174000", "123e4567-e89b-42d3-a456-426614174001"],
    ["/talent/job/123e4567-e89b-42d3-a456-426614174000", "d".repeat(32)],
    ["/talent/intern/123e4567-e89b-42d3-a456-426614174000", "e".repeat(32)],
  ]
  try {
    for (const [path, ref] of paths) {
      Date.now = () => start
      const cookie = await functions.sealPartnerRef(ref, path)
      assert.ok(cookie)
      Date.now = () => start + 29 * 24 * 60 * 60 * 1000
      assert.deepEqual(await functions.readPartnerRef(cookie), { path, ref })
      assert.equal(await functions.readPartnerRef(cookie.replace(encodeURIComponent(path), "%2Fjobs%2Ftampered")), null)
      Date.now = () => start + 30 * 24 * 60 * 60 * 1000
      assert.equal(await functions.readPartnerRef(cookie), null)
    }
  } finally {
    Date.now = actualNow
  }
  console.log("PASS six attribution paths, path tampering rejection and 30-day expiry")
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
