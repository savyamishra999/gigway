import directory from "./india-districts.json"

export type IndiaLocation = { state: string; district: string }
export const indiaStates: { state: string; districts: string[] }[] = directory.states

export function indiaLocation(state: unknown, district: unknown): IndiaLocation | null {
  if (typeof state !== "string" || typeof district !== "string") return null
  const region = indiaStates.find(item => item.state === state)
  return region?.districts.includes(district) ? { state, district } : null
}

export function legacyIndiaLocation(city: unknown): IndiaLocation | null {
  if (typeof city !== "string" || !city.trim()) return null
  const name = city.trim().toLowerCase()
  const matches = indiaStates.flatMap(({ state, districts }) => districts
    .filter(district => district.toLowerCase() === name).map(district => ({ state, district })))
  return matches.length === 1 ? matches[0] : null
}

export function searchIndiaDistrict(value: string): IndiaLocation | null {
  const query = value.trim().toLowerCase()
  if (query === "noida" || query === "noida / gautam buddha nagar") {
    return indiaLocation("Uttar Pradesh", "Gautam Buddha Nagar")
  }
  const [district, state] = value.split(",").map(part => part.trim())
  return state ? indiaLocation(state, district) : legacyIndiaLocation(district)
}
