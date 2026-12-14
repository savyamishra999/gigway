const mappings = [
  { match: /\b(proofread\w*|copywrit\w*|content writ\w*|copy edit\w*)\b/i, label: "Writing", jobs: "writing", gigs: "writing" },
  { match: /\b(full[ -]stack|front[ -]end|back[ -]end|web develop\w*|software engineer\w*)\b/i, label: "Tech", jobs: "web-development", gigs: "development" },
  { match: /\b(graphic design\w*|logo design\w*|ui[ /-]ux)\b/i, label: "Design", jobs: "design", gigs: "design" },
  { match: /\b(marketing|seo|social media manag\w*)\b/i, label: "Marketing", jobs: "marketing", gigs: "marketing" },
] as const

export function suggestListingCategory(title: string, table: "jobs" | "gigs") {
  const matches = mappings.filter(rule => rule.match.test(title))
  return matches.length === 1 ? { label: matches[0].label, category: matches[0][table] } : null
}
