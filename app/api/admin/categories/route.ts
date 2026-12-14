import { adminViewer } from "@/lib/admin/access"
import { uuid } from "@/lib/marketplace/applications"
import { suggestListingCategory } from "@/lib/marketplace/listing-category"
import { onboardingDb } from "@/lib/onboarding/server"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || !await adminViewer()) {
    return Response.json({ error: "Forbidden." }, { status: 403 })
  }
  const form = await request.formData().catch(() => null)
  const table = form?.get("table"), id = form?.get("id"), expectedTitle = form?.get("title"), expectedCategory = form?.get("category")
  if ((table !== "jobs" && table !== "gigs") || !uuid(id) || typeof expectedTitle !== "string" || typeof expectedCategory !== "string") {
    return Response.json({ error: "Invalid listing." }, { status: 400 })
  }
  const db = onboardingDb()
  const { data, error } = await db.from(table).select("title,category").eq("id", id).eq("status", "active").maybeSingle()
  if (error) return Response.json({ error: "Could not load the listing." }, { status: 503 })
  const suggestion = data && suggestListingCategory(data.title, table)
  if (!data || !suggestion || data.title !== expectedTitle || (data.category ?? "") !== expectedCategory) {
    return Response.json({ error: "The listing changed. Refresh to review the current suggestion." }, { status: 409 })
  }
  const update = db.from(table).update({ category: suggestion.category }).eq("id", id).eq("title", data.title).eq("status", "active")
  const result = await (data.category == null ? update.is("category", null) : update.eq("category", data.category)).select("id").maybeSingle()
  if (result.error) return Response.json({ error: "Could not save the category." }, { status: 503 })
  if (!result.data) return Response.json({ error: "The listing changed. Refresh and try again." }, { status: 409 })
  return Response.json({ message: "Category updated." })
}
