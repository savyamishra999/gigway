import { redirect } from "next/navigation"
import { adminViewer } from "@/lib/admin/access"
import { onboardingDb } from "@/lib/onboarding/server"
import { journeys, stages, type Journey, type Stage } from "@/lib/onboarding/activation"

const journeyLabels: Record<Journey, string> = {
  browse: "Browse work", apply_job: "Apply for a job", apply_project: "Apply for a project",
  apply_internship: "Apply for an internship", post_job: "Post a job", post_project: "Post a project",
  offer_service: "Set up a freelancer profile", edit_profile: "Edit profile",
}
const stageLabels: Record<Stage, string> = {
  signed_in: "Signed in", action_opened: "Action opened", form_started: "Form started",
  save_failed: "Save failed", save_succeeded: "Saved",
}

export default async function ActivationOverview() {
  if (!await adminViewer()) redirect("/login")
  const { data, error } = await onboardingDb().rpc("marketplace_activation_overview")
  const counts = new Map<string, number>((data ?? []).map((row: { journey: Journey; stage: Stage; accounts: number }) => [
    row.journey + ":" + row.stage, Number(row.accounts),
  ]))
  return <main className="mx-auto max-w-5xl space-y-4 px-4 py-8 text-slate-900">
    <h1 className="text-xl font-bold">First actions and drop-off</h1>
    <p className="max-w-prose text-sm text-slate-600">Accounts that first reached each step in the last 30 days. A person can fail a save and later succeed, so those columns can overlap. Counts start with this update.</p>
    {error ? <p role="alert">Could not load activity counts.</p> : <div className="overflow-x-auto rounded-xl border bg-white">
      <table className="w-full min-w-[42rem] text-left text-sm">
        <thead className="bg-slate-50"><tr><th scope="col" className="p-3">Action</th>
          {stages.map(stage => <th key={stage} scope="col" className="p-3">{stageLabels[stage]}</th>)}</tr></thead>
        <tbody>{journeys.map(journey => <tr key={journey} className="border-t">
          <th scope="row" className="p-3">{journeyLabels[journey]}</th>
          {stages.map(stage => <td className="p-3 tabular-nums" key={stage}>{counts.get(journey + ":" + stage) ?? 0}</td>)}
        </tr>)}</tbody>
      </table>
    </div>}
  </main>
}
