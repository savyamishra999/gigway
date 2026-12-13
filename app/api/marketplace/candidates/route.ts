import { randomUUID } from "node:crypto"
import { applicationViewer, uuid } from "@/lib/marketplace/applications"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Invalid origin." }, { status: 403 })
  const viewer = await applicationViewer()
  if (!viewer?.profile.unlocked_roles.includes("consultant")) return Response.json({ error: "Consultant role required." }, { status: 403 })
  if (Number(request.headers.get("content-length")) > 4_000_000) return Response.json({ error: "Batch must be under 4 MB." }, { status: 413 })
  const form = await request.formData().catch(() => null)
  const job = form?.get("job")
  if (!form || !uuid(job) || form.get("consent") !== "yes") return Response.json({ error: "Choose an open vacancy and confirm candidate consent." }, { status: 400 })
  const { db, user } = viewer
  const vacancy = await db.from("jobs").select("id").eq("id", job).eq("status", "active")
    .or("client_id.eq." + user.id + ",poster_id.eq." + user.id).maybeSingle()
  if (!vacancy.data) return Response.json({ error: "Choose an open vacancy you manage." }, { status: 404 })
  const files = form.getAll("cv")
  const names = form.getAll("name"), phones = form.getAll("phone"), cities = form.getAll("city")
  if (!files.length || files.length > 5 || [names, phones, cities].some(group => group.length !== files.length)) return Response.json({ error: "Submit between one and five complete candidate entries." }, { status: 400 })
  const rows = []
  let bytes = 0
  for (let index = 0; index < files.length; index++) {
    const [name, phone, city] = [names[index], phones[index], cities[index]].map(value => typeof value === "string" ? value.trim() : "")
    const pdf = files[index]
    if (!(pdf instanceof File) || pdf.type !== "application/pdf" || pdf.size > 3_000_000 ||
      await pdf.slice(0, 5).text() !== "%PDF-" || !name || name.length > 100 ||
      !/^[0-9]{10}$/.test(phone) || !city || city.length > 100) return Response.json({ error: "Check all candidate details and PDF files." }, { status: 400 })
    bytes += pdf.size
    rows.push({ pdf, candidate_name: name, phone, city, job_id: job, consultant_id: user.id, file_path: user.id + "/candidates/" + randomUUID() + ".pdf" })
  }
  if (bytes > 3_900_000) return Response.json({ error: "Batch PDFs must total less than 3.9 MB." }, { status: 413 })
  const bucket = db.storage.from("marketplace-onboarding")
  const uploaded: string[] = []
  for (const row of rows) {
    const result = await bucket.upload(row.file_path, row.pdf, { contentType: "application/pdf" })
    if (result.error) {
      if (uploaded.length) await bucket.remove(uploaded)
      return Response.json({ error: "Upload failed. No candidates were saved." }, { status: 503 })
    }
    uploaded.push(row.file_path)
  }
  const { error } = await db.from("marketplace_candidate_cv").insert(rows.map(({ pdf, ...row }) => row))
  if (error) return Response.json({ error: "Could not confirm the save. Check candidates before retrying." }, { status: 503 })
  return Response.json({ count: rows.length }, { status: 201 })
}
