import { candidateTypes, isCandidateType } from "@/lib/marketplace/candidate-terms"
import { UserRound } from "lucide-react"
import { IconTile } from "./WorkspaceUI"

export type MaskedCandidateProfile = {
  id: string; first_name: string; highest_qualification: string; candidate_type: string
  skills: string[]; home_state: string | null; home_district: string | null; has_voice: boolean
}

export default function MaskedCandidate({ profile, slug }: { profile: MaskedCandidateProfile; slug?: string }) {
  return <div className="min-w-0 space-y-2 break-words">
    <div className="flex items-start gap-3"><IconTile icon={UserRound} tone={2} /><div className="min-w-0">
      <h2 className="font-bold">{profile.first_name}</h2>
      <p className="text-sm text-slate-600">{profile.highest_qualification} · {isCandidateType(profile.candidate_type) ? candidateTypes[profile.candidate_type] : "Opportunity seeker"}</p>
    </div></div>
    {(profile.home_district || profile.home_state) && <p className="text-sm">{[profile.home_district, profile.home_state].filter(Boolean).join(", ")}</p>}
    {profile.skills.length > 0 && <p className="text-sm">{profile.skills.join(" · ")}</p>}
    {profile.has_voice && <audio controls preload="none" aria-label="Candidate voice intro" className="max-w-full"
      src={"/api/marketplace/candidate-pitches/" + profile.id + "/voice" + (slug ? "?pitch=" + slug : "")} />}
    <p className="text-sm text-brand-slate">Phone, email and résumé are private.</p>
  </div>
}
