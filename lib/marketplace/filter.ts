import { indiaLocation, legacyIndiaLocation, type IndiaLocation } from "./india-location"

export type LocationParams = { mode?: string; state?: string; district?: string; city?: string }
export type ListingFilter = { mode: "online" | "local"; location: IndiaLocation | null }

export function parseListingFilter(params: { mode?: unknown; state?: unknown; district?: unknown; city?: unknown }): ListingFilter {
  if (params.mode !== "local") return { mode: "online", location: null }
  const location = params.state != null || params.district != null
    ? indiaLocation(params.state, params.district) : legacyIndiaLocation(params.city)
  return { mode: "local", location }
}

export function listingQueryParams(filter: ListingFilter) {
  return new URLSearchParams({ mode: filter.mode, ...filter.location })
}

export function filterListings<T>(query: T, filter: ListingFilter): T {
  const scope = query as { eq(field: string, value: string): T }
  const scoped = scope.eq("work_mode", filter.mode) as { eq(field: string, value: string): T }
  if (filter.mode === "online") return scoped as T
  const local = scoped.eq("target_state", filter.location?.state ?? "") as { eq(field: string, value: string): T }
  return local.eq("target_district", filter.location?.district ?? "")
}

export function listingLocation(body: Record<string, unknown>) {
  const work_mode = body.work_mode ?? "online"
  if (work_mode !== "online" && work_mode !== "local") return null
  if (work_mode === "online") return { work_mode, target_city: null, target_state: null, target_district: null }
  const location = body.target_state != null || body.target_district != null
    ? indiaLocation(body.target_state, body.target_district) : legacyIndiaLocation(body.target_city)
  return location ? { work_mode, target_city: location.district, target_state: location.state, target_district: location.district } : null
}
