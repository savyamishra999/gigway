import { randomUUID } from "node:crypto"
import { cookies } from "next/headers"
import { getViewer } from "@/lib/auth/server"
import { onboardingDb } from "@/lib/onboarding/server"
import { uuid } from "@/lib/marketplace/applications"
import { cookieName, tokenHash } from "@/lib/marketplace/payment"

const cache = { "Cache-Control": "private, no-store" }
const objectName = /^[a-f0-9-]{36}-[a-zA-Z0-9._-]{1,100}$/
const extensions: Record<string, string> = {
  "application/pdf": "pdf", "application/zip": "zip", "image/jpeg": "jpg",
  "image/png": "png", "image/webp": "webp", "text/plain": "txt",
}
type Context = { params: Promise<{ id: string }> }

async function access(id: string) {
  const [user, jar] = await Promise.all([getViewer(), cookies()])
  const token = jar.get(cookieName(id))?.value
  const db = onboardingDb()
  const { data } = await db.from("orders").select("buyer_user_id,freelancer_id,guest_token_hash,work_status")
    .eq("id", id).eq("payment_status", "paid").maybeSingle()
  if (!data) return null
  const seller = Boolean(user && user.id === data.freelancer_id)
  const buyer = Boolean(user && user.id === data.buyer_user_id) || Boolean(token && tokenHash(token) === data.guest_token_hash)
  if (!seller && !buyer) return null
  return { seller, status: data.work_status, bucket: db.storage.from("marketplace-order-files") }
}

export async function GET(request: Request, { params }: Context) {
  const { id } = await params
  const viewer = uuid(id) ? await access(id) : null
  if (!viewer) return new Response(null, { status: 404, headers: cache })
  const file = new URL(request.url).searchParams.get("download")
  if (file !== null) {
    if (!objectName.test(file)) return new Response(null, { status: 404, headers: cache })
    const { data } = await viewer.bucket.createSignedUrl(id + "/" + file, 60, { download: file.slice(37) })
    if (!data) return new Response(null, { status: 404, headers: cache })
    return Response.json({ url: data.signedUrl }, { headers: cache })
  }
  const { data, error } = await viewer.bucket.list(id, { limit: 40 })
  if (error) return Response.json({ error: "Could not load attachments." }, { status: 503, headers: cache })
  return Response.json({ files: data.filter(entry => objectName.test(entry.name)).map(entry => entry.name) }, { headers: cache })
}

export async function POST(request: Request, { params }: Context) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response(null, { status: 403 })
  const { id } = await params
  const viewer = uuid(id) ? await access(id) : null
  if (!viewer?.seller || viewer.status !== "in_progress") return new Response(null, { status: 403, headers: cache })
  const file = await request.json().catch(() => null)
  const extension = typeof file?.type === "string" ? extensions[file.type] : undefined
  if (!extension || !Number.isSafeInteger(file?.size) || file.size < 1 || file.size >= 10000000 || typeof file?.name !== "string") {
    return Response.json({ error: "Choose a supported file smaller than 10 MB." }, { status: 400, headers: cache })
  }
  const name = file.name.replace(/.[^.]*$/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "delivery"
  const path = id + "/" + randomUUID() + "-" + name + "." + extension
  const { data, error } = await viewer.bucket.createSignedUploadUrl(path, { upsert: false })
  if (error) return Response.json({ error: "Could not prepare upload." }, { status: 503, headers: cache })
  return Response.json({ path: data.path, token: data.token }, { headers: cache })
}
