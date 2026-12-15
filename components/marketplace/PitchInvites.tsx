import { onboardingDb } from "@/lib/onboarding/server"
import WalletForm from "./WalletForm"

const time = (value: string) => new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
}).format(new Date(value)) + " IST"

export default async function PitchInvites({ id, employer }: { id: string; employer: boolean }) {
  const { data, error } = await onboardingDb().from("marketplace_pitch_invites")
    .select("id,status,interview_at,instructions,jobs(title)").eq(employer ? "employer_id" : "candidate_id", id)
    .order("created_at", { ascending: false }).limit(50)
  return <section id="interviews" className="scroll-mt-48 space-y-3 rounded-xl border bg-white p-4">
    <h2 className="text-lg font-bold">{employer ? "Candidate referral interviews" : "Interview requests"}</h2>
    {error ? <p role="alert">Interview requests could not be loaded.</p> : !data.length ? <p>No referral interviews yet.</p> : data.map(item => {
      const job = Array.isArray(item.jobs) ? item.jobs[0] : item.jobs
      const expired = Date.parse(item.interview_at) <= Date.now()
      return <article key={item.id} className="space-y-2 rounded-lg border p-3">
        <h3 className="font-bold">{job?.title || "Opportunity"}</h3>
        <p className="text-sm capitalize">{item.status === "pending" && expired ? "Expired" : item.status} · {time(item.interview_at)}</p>
        <p className="whitespace-pre-wrap break-words text-sm">{item.instructions}</p>
        {employer && item.status === "accepted" && <a href="/dashboard/employer?tab=work#work" className="font-bold text-brand-indigo underline">Manage application and hiring fee</a>}
        {!employer && item.status === "pending" && <div className="grid gap-2 sm:grid-cols-2">
          {!expired && <WalletForm endpoint="/api/marketplace/candidate-pitches" label="Accept interview">
            <input type="hidden" name="operation" value="accept" /><input type="hidden" name="invite" value={item.id} />
          </WalletForm>}
          <WalletForm endpoint="/api/marketplace/candidate-pitches" label="Decline">
            <input type="hidden" name="operation" value="decline" /><input type="hidden" name="invite" value={item.id} />
          </WalletForm>
        </div>}
      </article>
    })}
  </section>
}
