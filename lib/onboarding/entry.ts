import { isDirectRole } from "./roles"

export function onboardingIntent(value: unknown) {
  return isDirectRole(value) ? value : undefined
}

export function withOnboardingIntent(href: string, value: unknown) {
  const intent = onboardingIntent(value)
  if (!intent) return href
  return href + (href.includes("?") ? "&" : "?") + "intent=" + encodeURIComponent(intent)
}
