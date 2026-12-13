import "server-only"
import { cookies } from "next/headers"
import { parseListingFilter } from "./filter"

export async function listingFilter(params: { mode?: string; city?: string }, defaultCity = "") {
  const jar = await cookies()
  const saved = jar.get("gigway_marketplace")?.value
  const filter = new URLSearchParams(saved)
  return parseListingFilter({
    mode: params.mode ?? filter.get("mode"),
    city: params.mode ? params.city : params.city ?? filter.get("city"),
  }, defaultCity)
}
