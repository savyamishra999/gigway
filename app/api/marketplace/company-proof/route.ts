import { adminViewer } from "@/lib/admin/access"
import { getViewer } from "@/lib/auth/server"
import { onboardingDb } from "@/lib/onboarding/server"
import { uuid } from "@/lib/marketplace/applications"

const bucket = "company-proofs"
const proofTypes = new Set(["GST", "Udyam", "Visiting card", "Shop photo"])
const privateHeaders = { "Cache-Control": "private, no-store" }

export async function POST(request: Request) {
  const path = new URL(request.url)
  if (request.headers.get("origin") !== path.origin) return new Response(null, { status: 403 })
  if (Number(request.headers.get("content-length")) > 3_200_000) {
    return Response.json({ error: "Upload a proof smaller than 3 MB." }, { status: 413 })
  }
  const form = await request.formData().catch(() => null)
  const operation = form?.get("operation")
  const db = onboardingDb()

  if (operation === "approve" || operation === "reject") {
    const admin = await adminViewer()
    if (!admin) return new Response(null, { status: 403 })
    const id = form?.get("id")
    if (!uuid(id)) return new Response(null, { status: 400 })
    const result = await db.from("marketplace_company_verifications")
      .update({ status: operation === "approve" ? "approved" : "rejected", reviewed_at: new Date().toISOString(), reviewed_by: admin.id })
      .eq("id", id).eq("status", "pending").select("id").maybeSingle()
    if (result.error || !result.data) return Response.json({ error: "This review could not be saved." }, { status: 409 })
    return Response.redirect(new URL("/admin/company-verifications", path), 303)
  }

  const user = await getViewer()
  if (!user) return new Response(null, { status: 401 })
  const profile = await db.from("profiles").select("unlocked_roles,role_metadata,is_banned").eq("id", user.id).single()
  const employer = profile.data?.role_metadata?.employer
  if (profile.error || profile.data?.is_banned || !profile.data?.unlocked_roles?.includes("employer") || employer?.entity !== "Company") {
    return Response.json({ error: "Complete company setup as an Employer first." }, { status: 403 })
  }
  const proof = form?.get("proof")
  const type = String(form?.get("type") ?? "")
  if (!proofTypes.has(type) || !(proof instanceof File) || proof.size < 8 || proof.size > 3_145_728) {
    return Response.json({ error: "Choose a PDF, JPEG or PNG proof under 3 MB." }, { status: 400 })
  }
  const marker = Buffer.from(await proof.slice(0, 8).arrayBuffer()).toString("hex")
  const format = marker.startsWith("255044462d") ? ["pdf", "application/pdf"]
    : marker.startsWith("ffd8ff") ? ["jpg", "image/jpeg"]
    : marker === "89504e470d0a1a0a" ? ["png", "image/png"] : null
  if (!format || proof.type !== format[1]) return Response.json({ error: "The file format could not be verified." }, { status: 400 })
  const key = user.id + "/" + crypto.randomUUID() + "." + format[0]
  const storage = db.storage.from(bucket)
  const upload = await storage.upload(key, proof, { contentType: format[1] })
  if (upload.error) return Response.json({ error: "Proof could not be uploaded." }, { status: 503 })
  const saved = await db.from("marketplace_company_verifications").insert({
    owner_id: user.id, business_name: String(employer.business || "Company").slice(0, 100), proof_type: type, storage_path: key,
  })
  if (saved.error) {
    if (saved.error.code === "23505") await storage.remove([key])
    return Response.json({ error: saved.error.code === "23505" ? "A company proof is already awaiting review." : "Could not save the submission." }, { status: saved.error.code === "23505" ? 409 : 503 })
  }
  return Response.redirect(new URL("/dashboard/company-verification", path), 303)
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id")
  if (!uuid(id) || !await adminViewer()) return new Response(null, { status: 404, headers: privateHeaders })
  const db = onboardingDb()
  const { data } = await db.from("marketplace_company_verifications").select("storage_path").eq("id", id).maybeSingle()
  if (!data) return new Response(null, { status: 404, headers: privateHeaders })
  const proof = await db.storage.from(bucket).createSignedUrl(data.storage_path, 45, { download: true })
  return proof.data ? new Response(null, { status: 303, headers: { ...privateHeaders, Location: proof.data.signedUrl } })
    : new Response(null, { status: 404, headers: privateHeaders })
}
