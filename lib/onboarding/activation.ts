import { onboardingIntent } from "@/lib/onboarding/entry"

export const journeys = ["browse", "apply_job", "apply_project", "apply_internship", "post_job", "post_project", "offer_service", "edit_profile"] as const
export type Journey = typeof journeys[number]
export const stages = ["signed_in", "action_opened", "form_started", "save_failed", "save_succeeded"] as const
export type Stage = typeof stages[number]

export function activationJourney(value: unknown): value is Journey {
  return typeof value === "string" && journeys.includes(value as Journey)
}

export function activationStage(value: unknown): value is Stage {
  return typeof value === "string" && stages.includes(value as Stage)
}

export const nextActions: Record<Journey, { title: string; detail: string; label: string; href: string }> = {
  browse: { title: "Find work on GigWay", detail: "Browse current openings and pick a role that fits.", label: "Browse jobs", href: "/jobs" },
  apply_job: { title: "Find your next job", detail: "Open a matching job and apply. We’ll ask for any missing details there.", label: "Browse jobs", href: "/jobs" },
  apply_internship: { title: "Find an internship", detail: "See paid and certificate internships and apply to the ones you like.", label: "Browse internships", href: "/jobs?type=internship" },
  apply_project: { title: "Find freelance projects", detail: "Browse client projects and apply for work that fits your skills.", label: "Browse projects", href: "/projects" },
  post_job: { title: "Post your first opening", detail: "Start with a job title, location and salary. Add more details when ready.", label: "Post an opening", href: "/jobs/new" },
  post_project: { title: "Post your first project", detail: "Tell freelancers what you need and set a budget.", label: "Post a project", href: "/projects/new" },
  offer_service: { title: "Show clients what you can do", detail: "Add a short headline and your skills so clients can understand what you offer.", label: "Add skills and headline", href: "/profile/edit?start=freelancer" },
  edit_profile: { title: "Make your profile yours", detail: "Add a headline and skills to show customers what you can do.", label: "Edit profile", href: "/profile/edit" },
}

export function journeyFromIntent(intent: unknown, next = ""): Journey {
  const url = new URL(next || "/", "https://gigway.invalid")
  if (url.pathname === "/jobs/new") return "post_job"
  if (url.pathname === "/projects/new") return "post_project"
  if (url.pathname.startsWith("/jobs/") && url.searchParams.get("apply") === "1") return "apply_job"
  if (url.pathname.startsWith("/projects/") && url.searchParams.get("apply") === "1") return "apply_project"
  if (url.pathname === "/profile/edit") return "edit_profile"
  switch (onboardingIntent(intent)) {
    case "employer": return "post_job"
    case "freelancer": return "offer_service"
    case "job_seeker": return "apply_job"
    case "intern": return "apply_internship"
    default: return "browse"
  }
}
