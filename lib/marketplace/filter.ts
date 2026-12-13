export type ListingFilter = { mode: "online" | "local"; city: string }

export function parseListingFilter(params: { mode?: unknown; city?: unknown }, defaultCity = ""): ListingFilter {
  const city = typeof params.city === "string" ? params.city.trim().slice(0, 100) : defaultCity.trim().slice(0, 100)
  return { mode: params.mode === "local" ? "local" : "online", city }
}

export function filterListings<T>(query: T, filter: ListingFilter): T {
  const scope = query as { eq(field: string, value: string): T }
  const scoped = scope.eq("work_mode", filter.mode) as { eq(field: string, value: string): T }
  return filter.mode === "local" ? scoped.eq("target_city", filter.city) : scoped as T
}

export function listingLocation(body: Record<string, unknown>) {
  const work_mode = body.work_mode ?? "online"
  const city = typeof body.target_city === "string" ? body.target_city.trim() : ""
  if (work_mode !== "online" && work_mode !== "local") return null
  if (work_mode === "local" && (!city || city.length > 100)) return null
  return { work_mode, target_city: work_mode === "local" ? city : null }
}
