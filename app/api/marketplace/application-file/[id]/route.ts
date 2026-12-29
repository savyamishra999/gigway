import { applicationViewer, uuid } from "@/lib/marketplace/applications"

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuid(id)) return new Response(null, { status: 404 })
  const viewer = await applicationViewer()
  if (!viewer) return new Response(null, { status: 401 })
  const { db, user } = viewer
  const audio = new URL(request.url).searchParams.get("kind") === "audio"
  const { data: application } = await db.from("job_applications").select("job_id,applicant_id").eq("id", id).maybeSingle()
  if (!application) return new Response(null, { status: 404 })
  if (application.applicant_id !== user.id) {
    const { data: job } = await db.from("jobs").select("client_id,poster_id,source_note,is_claimed").eq("id", application.job_id).maybeSingle()
    if (!job || !job.is_claimed || (job.source_note && !audio) || ![job.client_id, job.poster_id].includes(user.id)) return new Response(null, { status: 404 })
  }
  const { data: file } = await db.from("marketplace_application_files").select("resume_path,audio_path").eq("application_id", id).maybeSingle()
  const path = audio ? file?.audio_path : file?.resume_path
  if (!path?.startsWith(application.applicant_id + "/")) return new Response(null, { status: 404 })
  const { data: blob, error } = await db.storage.from(audio ? "marketplace-application-audio" : "marketplace-onboarding").download(path)
  if (error || !blob) return new Response(null, { status: 404 })
  return new Response(blob, { headers: {
    "Content-Type": audio ? "audio/webm" : "application/pdf",
    "Content-Disposition": audio ? "inline" : 'attachment; filename="resume.pdf"',
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } })
}
