export const roles = {
  employer: { title: "Employer", slug: "employer", actions: [["Post a job", "/jobs/new"], ["Post a project", "/projects/new"], ["Find talent", "/freelancers"]] },
  freelancer: { title: "Freelancer", slug: "freelancer", actions: [["Offer a service", "/gigs/new"], ["Find projects", "/projects"]] },
  job_seeker: { title: "Job seeker", slug: "job-seeker", actions: [["Find jobs", "/jobs"], ["Check resume score", "/tools/resume-analyzer"], ["Create a pitch", "/tools/pitch"]] },
  gig_partner: { title: "GigPartner", slug: "gig-partner", actions: [["Browse services to share", "/gigs"], ["Partner program", "/partners"]] },
  consultant: { title: "Job consultant", slug: "consultant", actions: [["Browse jobs", "/jobs"], ["Find talent", "/freelancers"], ["Partner program", "/partners"]] },
} as const

export type Role = keyof typeof roles
export const isRole = (value: unknown): value is Role =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(roles, value)
export const dashboard = (role: Role) => "/dashboard/" + roles[role].slug
export const cities = ["Ahmedabad", "Bengaluru", "Bhopal", "Chandigarh", "Chennai", "Delhi", "Gurugram", "Hyderabad", "Indore", "Jaipur", "Kanpur", "Kochi", "Kolkata", "Lucknow", "Mumbai", "Nagpur", "Noida", "Patna", "Pune", "Surat", "Varanasi"]
export const workModes = ["Online/Remote", "Local City Jobs"]
export const categories = ["Tech & Web", "Design & Video", "Writing & Editing", "Sales & Marketing", "Data & Back-Office"]
export const channels = ["WhatsApp", "Instagram", "Local Network"]
export const jobCategories = ["Showroom Sales", "Office Staff", "Developer", "Telecaller", "Other"]
