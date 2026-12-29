import { isAdminEmail } from "@/lib/admin/access"
import { randomUUID } from "node:crypto"
import sharp from "sharp"
import { applicationViewer } from "@/lib/marketplace/applications"
import { marketplaceSmokeService } from "@/lib/marketplace/payment"
import { setupDestination } from "@/lib/onboarding/server"

export async function GET() {
  const viewer = await applicationViewer()
  if (!viewer) return Response.json({ error: "Sign in first." }, { status: 401 })
  const { data, error } = await viewer.db.rpc("marketplace_wallet_balance", { p_owner: viewer.user.id })
  if (error) return Response.json({ error: "Balance unavailable." }, { status: 503 })
  const destination = setupDestination(viewer.profile)
  return Response.json({
    available: Number(data?.available ?? 0),
    dashboard: isAdminEmail(viewer.user.email) ? "/admin" : destination.startsWith("/dashboard") ? destination : "/dashboard",
  }, { headers: { "Cache-Control": "private, no-store" } })
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error:"Invalid origin." },{status:403})
  const viewer = await applicationViewer()
  if (!viewer) return Response.json({ error:"Sign in first." },{status:401})
  if (Number(request.headers.get("content-length")) > 1_100_000) return Response.json({ error:"QR is too large." },{status:413})
  const form = await request.formData().catch(() => null)
  const { db,user } = viewer
  if (form?.get("operation") === "withdraw") {
    const amount = Number(form.get("amount"))
    const smoke = marketplaceSmokeService()
    const isSmoke = !!smoke && amount >= 5 && amount <= 9
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10000000) return Response.json({ error:"Enter a valid whole rupee amount." },{status:400})
    const result = isSmoke
      ? await db.rpc("marketplace_withdraw_smoke",{p_owner:user.id,p_service:smoke,p_amount:amount*100})
      : await db.rpc("marketplace_withdraw",{p_owner:user.id,p_amount:amount*100})
    if (result.error || !result.data) return Response.json({ error:"Check your available balance and payout details." },{status:409})
    return Response.json({ success:true })
  }
  if (form?.get("operation") !== "destination") return Response.json({ error:"Invalid wallet action." },{status:400})
  const upi = String(form.get("upi") || "").trim()
  const file = form.get("qr")
  const updates: Record<string,string|null> = { upi_id:upi || null }
  if (upi && !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,30}$/.test(upi)) return Response.json({ error:"Enter a valid UPI ID." },{status:400})
  if (file instanceof File && file.size) {
    if (file.size > 1_000_000 || !["image/png","image/jpeg"].includes(file.type)) return Response.json({ error:"Use a PNG or JPEG QR image under 1 MB." },{status:400})
    try {
      const png = await sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:4_000_000}).resize({width:1000,height:1000,fit:"inside",withoutEnlargement:true}).png().toBuffer()
      if (png.length > 1_000_000) return Response.json({ error:"QR is too large." },{status:400})
      updates.qr_code_url = user.id + "/payout/" + randomUUID() + ".png"
      const uploaded = await db.storage.from("marketplace-payout-qr").upload(updates.qr_code_url,png,{contentType:"image/png"})
      if (uploaded.error) throw new Error("Upload failed")
    } catch { return Response.json({ error:"Could not read or save the QR image." },{status:400}) }
  }
  if (!upi && !updates.qr_code_url) return Response.json({ error:"Enter a UPI ID or upload a QR image." },{status:400})
  const result = await db.from("profiles").update(updates).eq("id",user.id)
  return result.error ? Response.json({ error:"Could not save payout details." },{status:503}) : Response.json({ success:true })
}
