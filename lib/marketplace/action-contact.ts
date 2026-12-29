import "server-only"
import { indiaLocation } from "@/lib/marketplace/india-location"
import type { applicationViewer } from "@/lib/marketplace/applications"

export async function ensureActionContact(viewer: NonNullable<Awaited<ReturnType<typeof applicationViewer>>>, fields: {
  mobile?: unknown; state?: unknown; district?: unknown
}) {
  const profile = viewer.profile
  const savedMobile = /^[0-9]{10}$/.test(profile.mobile_number ?? "")
  const savedLocation = indiaLocation(profile.home_state, profile.home_district)
  const mobile = savedMobile ? profile.mobile_number : typeof fields.mobile === "string" ? fields.mobile.trim() : ""
  const location = savedLocation ?? indiaLocation(fields.state, fields.district)
  if (!mobile || !/^[0-9]{10}$/.test(mobile) || !location) return { ok: false, status: 400, error: "Enter a 10-digit mobile number and select your district." } as const
  if (!savedMobile || !savedLocation) {
    let update = viewer.db.from("profiles").update({
      ...(!savedMobile ? { mobile_number: mobile } : {}),
      ...(!savedLocation ? { home_state: location.state, home_district: location.district, city: location.district } : {}),
    }).eq("id", viewer.user.id).eq("is_banned", false)
    if (!savedMobile) update = profile.mobile_number == null ? update.is("mobile_number", null) : update.eq("mobile_number", profile.mobile_number)
    if (!savedLocation) {
      update = profile.home_state == null ? update.is("home_state", null) : update.eq("home_state", profile.home_state)
      update = profile.home_district == null ? update.is("home_district", null) : update.eq("home_district", profile.home_district)
    }
    const { error, data } = await update.select("id").maybeSingle()
    if (error?.code === "23505") return { ok: false, status: 409, error: "This mobile number is linked to another account." } as const
    if (error || !data) return { ok: false, status: 409, error: "Contact details could not be saved. Refresh and try again." } as const
  }
  return { ok: true, location } as const
}
