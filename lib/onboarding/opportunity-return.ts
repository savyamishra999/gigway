import { safeReturnTo } from "@/lib/auth/return-to"

export function opportunityReturn(value: unknown) {
  const next = safeReturnTo(value, "")
  if (/^\/candidate-pitch\/[a-f0-9]{32}\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(next)) return next
  if (/^\/talent\/(?:job|intern)\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\?ref=[a-f0-9]{32}$/.test(next)) return next
  return /^\/jobs\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?:\?referral=[a-f0-9]{24})?$/i.test(next) ? next : ""
}

export function withOpportunity(path: string, next?: unknown) {
  const target = opportunityReturn(next)
  return target ? path + "?next=" + encodeURIComponent(target) : path
}
