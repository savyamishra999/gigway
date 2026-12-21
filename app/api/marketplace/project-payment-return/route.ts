import { applicationViewer, uuid } from "@/lib/marketplace/applications"
import { leadSelect, reconcileLeadLink } from "@/lib/marketplace/project-payments"

export async function GET(request: Request) {
  const url = new URL(request.url)
  const id = url.searchParams.get("id")
  const viewer = await applicationViewer()
  if (!viewer || !uuid(id)) return Response.redirect(new URL("/login", url), 303)
  const { data } = await viewer.db.from("marketplace_purchases").select(leadSelect)
    .eq("id", id).eq("owner_id", viewer.user.id).eq("product", "project_lead").maybeSingle()
  if (!data) return new Response(null, { status: 404 })
  const state = await reconcileLeadLink(data).catch(() => "pending")
  return Response.redirect(new URL(`/projects/${data.target_id}?payment=${state === "paid" ? "confirmed" : "pending"}`, url), 303)
}
