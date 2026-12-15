import CandidatePitch from "@/components/marketplace/CandidatePitch"

export const metadata = { title: "Candidate referral | GigWay", robots: { index: false, follow: false } }

export default async function CandidatePitchPage({ params }: { params: Promise<{ partner_slug: string; candidate_id: string }> }) {
  const { partner_slug: slug, candidate_id: candidate } = await params
  return <CandidatePitch slug={slug} candidate={candidate} />
}
