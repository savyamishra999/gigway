import { applicationViewer, uuid } from "@/lib/marketplace/applications"
import { isCandidateType, isPitchSlug, qualifications } from "@/lib/marketplace/candidate-terms"

const fail = (error: string, status: number) => Response.json({ error }, { status })

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return fail("Invalid origin.", 403)
  if (Number(request.headers.get("content-length")) > 16000) return fail("Request too large.", 413)
  const viewer = await applicationViewer()
  if (!viewer) return fail("Sign in to continue.", 401)
  const form = await request.formData().catch(() => null)
  const operation = form?.get("operation")
  const { db, user, profile } = viewer

  if (operation === "save-profile") {
    if (!profile.unlocked_roles.includes("job_seeker")) return fail("Set up your Job Seeker role first.", 403)
    const qualification = form?.get("highest_qualification"), type = form?.get("candidate_type")
    const recruiter = form?.get("recruiter") === "yes", share = form?.get("share") === "yes"
    if (typeof qualification !== "string" || !qualifications.includes(qualification) || !isCandidateType(type)) return fail("Choose your qualification and opportunity type.", 400)
    if (share && !recruiter) return fail("Enable recruiter visibility to share a masked pitch.", 400)
    const { data, error } = await db.rpc("marketplace_save_candidate_pitch_profile", {
      p_candidate: user.id, p_qualification: qualification, p_type: type,
      p_recruiter: recruiter, p_share: share, p_voice: form?.get("voice") === "yes",
    })
    return error || !data ? fail("Could not save your candidate preferences.", 503) : Response.json({ message: "Candidate preferences saved." })
  }

  const candidate = form?.get("candidate")
  if (operation === "share" && uuid(candidate)) {
    if (!profile.unlocked_roles.includes("gig_partner")) return fail("Set up your GigPartner role first.", 403)
    const kind = form?.get("kind")
    if (kind === "job" || kind === "intern") {
      const { data: eligible, error } = await db.from("marketplace_pitch_directory").select("id")
        .eq("id", candidate).in("candidate_type", [kind === "intern" ? "internship" : "job", "both"]).maybeSingle()
      if (error) return fail("Could not check candidate eligibility.", 503)
      if (!eligible) return fail("This candidate is no longer available to share.", 404)
    }
    const { data, error } = await db.rpc("marketplace_create_candidate_pitch", { p_partner: user.id, p_candidate: candidate })
    if (error) return fail("Could not create your pitch link.", 503)
    if (!isPitchSlug(data)) return fail("This candidate is no longer available to share.", 404)
    return Response.json({ url: kind === "job" || kind === "intern"
      ? "/talent/" + kind + "/" + candidate + "?ref=" + data
      : "/candidate-pitch/" + data + "/" + candidate })
  }

  const slug = form?.get("slug"), job = form?.get("job")
  if (operation === "invite" && isPitchSlug(slug) && uuid(candidate) && uuid(job)) {
    if (!profile.unlocked_roles.includes("employer")) return fail("Set up your Employer role first.", 403)
    const slot = form?.get("slot"), instructions = form?.get("instructions")
    if (typeof slot !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(slot) ||
      !Number.isFinite(Date.parse(slot + ":00+05:30")) || typeof instructions !== "string" || !instructions.trim() || instructions.length > 600) {
      return fail("Choose a valid interview time and include interview instructions.", 400)
    }
    const { data, error } = await db.rpc("marketplace_invite_pitch_candidate", {
      p_employer: user.id, p_slug: slug, p_candidate: candidate, p_job: job, p_at: slot + ":00+05:30", p_instructions: instructions.trim(),
    })
    if (error) return fail("Could not send the interview request.", 503)
    if (!data) return fail("This opportunity, pitch, or interview time is no longer eligible.", 409)
    return Response.json({ message: "Interview request sent. Check its status in your Employer dashboard." })
  }

  const invite = form?.get("invite")
  if ((operation === "accept" || operation === "decline") && uuid(invite)) {
    const { data, error } = await db.rpc("marketplace_respond_pitch_invite", { p_candidate: user.id, p_invite: invite, p_accept: operation === "accept" })
    if (error) return fail("Could not update the interview request.", 503)
    if (!data) return fail("This request is no longer available, or you already applied for this listing.", 409)
    return Response.json({ message: operation === "accept" ? "Interview accepted." : "Interview declined." })
  }
  return fail("Invalid candidate action.", 400)
}
