export const partnerCookie = "gigway_ref_partner"
export const referralLifetime = 30 * 24 * 60 * 60
export const offerSlug = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{24}$/.test(value)
export const partnerRef = (value: unknown): value is string => typeof value === "string" && /^(?:[a-f0-9]{24}|[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(value)

async function referralKey() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY
  return secret ? crypto.subtle.importKey("raw", new TextEncoder().encode("gigway-referral:" + secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]) : null
}

export async function sealPartnerRef(ref: string, path: string) {
  const key = await referralKey()
  if (!key) return null
  const payload = encodeURIComponent(path) + ":" + ref + ":" + (Math.floor(Date.now() / 1000) + referralLifetime)
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload))
  return payload + ":" + Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, "0")).join("")
}

export async function readPartnerRef(cookie: string | undefined) {
  const match = cookie?.match(/^([^:]{1,180}):([^:]+):(\d{10}):([a-f0-9]{64})$/)
  if (!match || !partnerRef(match[2]) || Number(match[3]) <= Date.now() / 1000) return null
  const key = await referralKey()
  const signature = Uint8Array.from(match[4].match(/../g)!, byte => parseInt(byte, 16))
  if (!key || !await crypto.subtle.verify("HMAC", key, signature, new TextEncoder().encode(match[0].slice(0, -65)))) return null
  return { path: decodeURIComponent(match[1]), ref: match[2] }
}
