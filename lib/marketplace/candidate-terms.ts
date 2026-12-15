export const qualifications = [
  "10th/12th Pass", "Graduate (BA/BCom/BSc)", "B.Tech / BCA",
  "MBA / Post Graduate", "Diploma / ITI", "Other",
]

export const candidateTypes = { job: "Job", internship: "Internship", both: "Both" } as const
export function isCandidateType(value: unknown): value is keyof typeof candidateTypes {
  return typeof value === "string" && Object.hasOwn(candidateTypes, value)
}

export function isPitchSlug(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value)
}
