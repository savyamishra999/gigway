import "server-only"
import { cookies } from "next/headers"
import { parseListingFilter, type LocationParams } from "./filter"
import { indiaLocation, legacyIndiaLocation } from "./india-location"

export async function listingFilter(params: LocationParams, profile?: { home_state?: unknown; home_district?: unknown; city?: unknown } | null) {
  const jar = await cookies()
  const saved = jar.get("gigway_marketplace")?.value
  const filter = new URLSearchParams(saved)
  const mode = params.mode ?? filter.get("mode")
  if (params.state !== undefined || params.district !== undefined || params.city !== undefined) {
    return parseListingFilter({ ...params, mode })
  }
  const savedLocation = indiaLocation(filter.get("state"), filter.get("district")) ?? legacyIndiaLocation(filter.get("city"))
  const profileLocation = indiaLocation(profile?.home_state, profile?.home_district) ?? legacyIndiaLocation(profile?.city)
  return parseListingFilter({ mode, ...(savedLocation ?? profileLocation) })
}
