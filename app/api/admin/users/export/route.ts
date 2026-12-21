import { adminViewer } from "@/lib/admin/access"
import { onboardingDb } from "@/lib/onboarding/server"
import { isRole } from "@/lib/onboarding/roles"

function cell(value: string | null) {
  const text = (value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ")
  const safe = /^\s*[=+@-]/u.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || !await adminViewer()) {
    return Response.json({ error: "Forbidden." }, { status: 403 })
  }
  const form = await request.formData().catch(() => null)
  const rawCity = form?.get("city"), role = form?.get("role")
  const city = typeof rawCity === "string" ? rawCity.trim().slice(0, 100) : ""
  const state = String(form?.get("state") ?? "").slice(0, 100)
  const district = String(form?.get("district") ?? "").slice(0, 100)
  const db = onboardingDb()
  const rows = ["Name,Mobile,Email,City,Consent"]
  const pageSize = 500
  let lastId = ""
  for (;;) {
    let query = db.from("profiles").select("id,full_name,mobile_number,contact_email,email,city,whatsapp_outreach_opt_in_at,is_banned")
      .order("id").limit(pageSize)
    if (lastId) query = query.gt("id", lastId)
    if (city) query = query.eq("city", city)
    if (state) query = query.eq("home_state", state)
    if (state && district) query = query.eq("home_district", district)
    if (isRole(role)) query = query.eq("active_role", role)
    const { data, error } = await query
    if (error) return Response.json({ error: "Export unavailable." }, { status: 503 })
    for (const profile of data) {
      const consent = Boolean(profile.whatsapp_outreach_opt_in_at && !profile.is_banned && /^[0-9]{10}$/.test(profile.mobile_number ?? ""))
      rows.push([profile.full_name, consent ? profile.mobile_number : null,
        consent ? (profile.contact_email || profile.email) : null, profile.city, consent ? "Yes" : "No"].map(cell).join(","))
    }
    if (data.length < pageSize) break
    lastId = data[data.length - 1].id
  }
  return new Response("\uFEFF" + rows.join("\r\n"), { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="gigway-users.csv"',
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } })
}
