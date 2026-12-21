import { cookies } from "next/headers"
import { getViewer } from "@/lib/auth/server"
import { onboardingDb } from "@/lib/onboarding/server"
import { uuid } from "@/lib/marketplace/applications"
import { cookieName, guestChatTopic, tokenHash } from "@/lib/marketplace/payment"

type Context = { params: Promise<{ id: string }> }
const privateHeaders = { "Cache-Control": "private, no-store" }

async function caller(id: string) {
  const [user, jar] = await Promise.all([getViewer(), cookies()])
  const token = jar.get(cookieName(id))?.value
  return { userId: user?.id ?? null, guestHash: token ? tokenHash(token) : null }
}

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params
  if (!uuid(id)) return new Response(null, { status: 404, headers: privateHeaders })
  const { userId, guestHash } = await caller(id)
  const db = onboardingDb()
  const order = await db.from("orders").select("buyer_user_id,freelancer_id,guest_token_hash")
    .eq("id", id).eq("payment_status", "paid").maybeSingle()
  if (order.error) return Response.json({ error: "Chat could not be loaded." }, { status: 503, headers: privateHeaders })
  const side = userId && userId === order.data?.freelancer_id ? "freelancer"
    : (userId && userId === order.data?.buyer_user_id) || (guestHash && guestHash === order.data?.guest_token_hash) ? "buyer" : null
  if (!side) return new Response(null, { status: 404, headers: privateHeaders })
  const { data, error } = await db.from("marketplace_order_messages")
    .select("id,side,body,created_at").eq("order_id", id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(100)
  return error ? Response.json({ error: "Chat could not be loaded." }, { status: 503, headers: privateHeaders })
    : Response.json({ side, messages: data.reverse() }, { headers: privateHeaders })
}

export async function POST(request: Request, { params }: Context) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Invalid origin." }, { status: 403, headers: privateHeaders })
  }
  const { id } = await params
  if (!uuid(id)) return new Response(null, { status: 404, headers: privateHeaders })
  const raw = await request.text()
  if (raw.length > 12000) return new Response(null, { status: 413, headers: privateHeaders })
  let body: unknown
  try { body = JSON.parse(raw)?.body } catch { return new Response(null, { status: 400, headers: privateHeaders }) }
  if (typeof body !== "string" || !body.trim() || body.length > 2000) {
    return Response.json({ error: "Enter a message of up to 2,000 characters." }, { status: 400, headers: privateHeaders })
  }
  const { userId, guestHash } = await caller(id)
  const db = onboardingDb()
  const { data, error } = await db.rpc("marketplace_send_order_message", {
    p_id: id, p_user: userId, p_guest_hash: guestHash, p_body: body,
  })
  if (error?.code === "22023") return Response.json({ error: error.message }, { status: 400, headers: privateHeaders })
  if (error || !data?.id) return Response.json({ error: "Message could not be sent." }, { status: error ? 503 : 404, headers: privateHeaders })
  const order = await db.from("orders").select("guest_token_hash").eq("id", id).maybeSingle()
  if (order.data?.guest_token_hash) {
    const channel = db.channel(guestChatTopic(order.data.guest_token_hash))
    try { await channel.httpSend("refresh", {}, { timeout: 1500 }) }
    catch { /* The saved message remains available through the authorized refresh endpoint. */ }
    finally { await db.removeChannel(channel) }
  }
  return Response.json({ success: true }, { status: 201, headers: privateHeaders })
}
