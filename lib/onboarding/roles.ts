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
export const workModes = ["Online/Remote", "Local City Jobs"]
export const categories = [
  "Tech & Web", "Design & Video", "Writing & Editing", "Sales & Marketing", "Data & Back-Office",
  "AI & Automation", "Mobile App Development", "E-commerce", "IT Support & Cloud",
  "Software Testing", "Graphic Design & Branding", "UI/UX Design", "Animation & Motion Graphics",
  "Photography & Videography", "Music & Audio Production", "Voiceover & Dubbing",
  "Translation & Localization", "SEO & Paid Advertising", "Social Media Management",
  "Lead Generation", "Virtual Assistance", "Customer Support", "Data Analytics",
  "Accounting & Bookkeeping", "HR & Recruitment", "Business Consulting",
  "Education & Tutoring", "Architecture & CAD", "Event Planning", "Other",
]
export const channels = ["WhatsApp", "Instagram", "Local Network"]
export const jobCategories = ["Showroom Sales", "Office Staff", "Developer", "Telecaller", "Other"]
export const jobSeekerCategories = [
  "Accountant", "Admin Assistant", "Auto Mechanic", "Banking & Insurance",
  "Beautician & Salon Staff", "Caregiver", "Cashier", "Civil & Site Engineer",
  "Computer Operator", "Construction & Skilled Trades", "Content Writer", "Cook & Kitchen Staff",
  "Customer Support", "Data Entry & Back Office", "Data Analyst", "Delivery Partner",
  "Developer", "Digital Marketing", "Driver", "Electrician", "Field Sales", "Fitness Trainer",
  "Graphic Designer", "Healthcare & Nursing", "Hotel & Hospitality", "Housekeeping",
  "HR & Recruitment", "IT Support", "Lab Technician", "Legal Assistant", "Logistics & Supply Chain",
  "Machine Operator", "Office Staff", "Operations", "Pharmacy", "Plumber", "Quality Control",
  "Receptionist", "Restaurant & Café Staff", "Retail Store Staff", "Security Guard",
  "Showroom Sales", "Social Media", "Software Testing", "Teacher & Tutor", "Telecaller",
  "UI/UX Designer", "Video Editor", "Warehouse & Inventory", "Other",
]
