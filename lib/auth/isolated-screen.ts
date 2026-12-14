export function isIsolatedAuthScreen(pathname: string) {
  return /^\/(login|signup|onboarding)(\/|$)/.test(pathname)
}
