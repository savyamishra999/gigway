import { applicationViewer } from "@/lib/marketplace/applications"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Invalid origin." }, { status: 403 })
  const viewer = await applicationViewer()
  if (!viewer) return Response.json({ error: "Sign in to continue." }, { status: 401 })
  const choice = (await request.formData().catch(() => null))?.get("choice")
  if (choice !== "opt-in" && choice !== "opt-out") return Response.json({ error: "Choose a valid preference." }, { status: 400 })
  const number = viewer.profile.mobile_number
  if (choice === "opt-in" && !/^[0-9]{10}$/.test(number ?? "")) {
    return Response.json({ error: "Save a 10-digit mobile number in your profile first." }, { status: 409 })
  }
  const query = viewer.db.from("profiles").update({ whatsapp_outreach_opt_in_at: choice === "opt-in" ? new Date().toISOString() : null })
    .eq("id", viewer.user.id)
  const { data, error } = await (choice === "opt-in" ? query.eq("mobile_number", number) : query).select("id").maybeSingle()
  if (error || !data) return Response.json({ error: "Preference could not be saved. Refresh and try again." }, { status: 409 })
  return Response.json({ message: choice === "opt-in" ? "WhatsApp updates enabled." : "WhatsApp updates disabled." })
}
