"use client"
import MarketplaceAction from "@/components/marketplace/MarketplaceAction"
interface ProposalFormProps { projectId: string; userId: string; onSuccess?: () => void; projectTitle?: string; projectDescription?: string }
// Preserve the component contract without a browser database write path.
export default function ProposalForm({ projectId, projectTitle }: ProposalFormProps) {
  return <section className="rounded-card border border-brand-borderLight bg-white p-6 text-center shadow-soft"><h3 className="mb-4 text-lg font-bold text-brand-midnight">Interested in this project?</h3><MarketplaceAction kind="project" listingId={projectId} title={projectTitle || "Project opportunity"} /></section>
}
