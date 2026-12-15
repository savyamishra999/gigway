"use client"

import { useState } from "react"
import { ExternalLink, Trash2, X, Briefcase } from "lucide-react"

interface JobRow {
  id: string
  title: string
  company_name: string | null
  job_type: string | null
  location: string | null
  created_at: string
  poster_name: string | null
  poster_email: string | null
}

function fmt(d: string) {
  return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" })
}

function typeBadge(t: string | null) {
  if (t === "full_time")  return "bg-[#4F46E5]/10 text-indigo-700"
  if (t === "part_time")  return "bg-[#FBBF24]/10 text-[#FBBF24]"
  if (t === "remote")     return "bg-[#4ADE80]/10 text-[#4ADE80]"
  if (t === "internship") return "bg-[#F97316]/10 text-[#F97316]"
  if (t === "contract")   return "bg-[#EC4899]/10 text-[#EC4899]"
  return "bg-slate-100 text-slate-600"
}

export default function AdminJobsClient({ initial }: { initial: JobRow[] }) {
  const [jobs, setJobs]       = useState(initial)
  const [target, setTarget]   = useState<JobRow | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [toast, setToast]     = useState("")

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 3000) }

  const confirmDelete = async () => {
    if (!target) return
    setDeleting(true)
    try {
      const res = await fetch("/api/admin/delete-job", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: target.id }),
      })
      if (res.ok) {
        setJobs(j => j.filter(x => x.id !== target.id))
        showToast("Job deleted")
        setTarget(null)
      } else {
        const d = await res.json()
        showToast(d.error || "Delete failed")
      }
    } catch { showToast("Network error") }
    setDeleting(false)
  }

  return (
    <>
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-100 border border-[#334155] text-slate-900 text-sm px-5 py-3 rounded-xl shadow-xl z-50">
          {toast}
        </div>
      )}

      {target && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 w-full max-w-sm">
            <div className="flex items-start justify-between mb-4">
              <h3 className="text-slate-900 font-black">Delete job permanently?</h3>
              <button onClick={() => setTarget(null)} className="text-slate-600 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 mb-5 text-sm">
              <p className="font-bold text-red-400 truncate">{target.title}</p>
              <p className="text-red-700/70 text-xs mt-1">{target.company_name || "No company"}</p>
              <p className="text-red-700 text-xs mt-2">This will permanently delete the job listing. Cannot be undone.</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setTarget(null)}
                className="flex-1 py-2.5 border border-[#334155] text-slate-600 rounded-xl text-sm hover:text-white hover:border-[#475569] transition-colors">
                Cancel
              </button>
              <button onClick={confirmDelete} disabled={deleting}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-black transition-colors disabled:opacity-50">
                {deleting ? "Deleting…" : "Delete Forever"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {jobs.length === 0 ? (
          <div className="flex flex-col items-center py-16 gap-3">
            <Briefcase className="h-8 w-8 text-slate-600" />
            <p className="text-slate-600 text-sm">No jobs posted yet</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left text-slate-600 font-semibold px-5 py-3 text-xs uppercase tracking-wide">Title</th>
                  <th className="text-left text-slate-600 font-semibold px-3 py-3 text-xs uppercase tracking-wide hidden sm:table-cell">Company</th>
                  <th className="text-left text-slate-600 font-semibold px-3 py-3 text-xs uppercase tracking-wide">Type</th>
                  <th className="text-left text-slate-600 font-semibold px-3 py-3 text-xs uppercase tracking-wide hidden md:table-cell">Location</th>
                  <th className="text-left text-slate-600 font-semibold px-3 py-3 text-xs uppercase tracking-wide hidden lg:table-cell">Date</th>
                  <th className="text-right text-slate-600 font-semibold px-5 py-3 text-xs uppercase tracking-wide">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {jobs.map(j => (
                  <tr key={j.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3">
                      <p className="text-slate-900 font-medium truncate max-w-[160px]">{j.title}</p>
                    </td>
                    <td className="px-3 py-3 hidden sm:table-cell">
                      <p className="text-slate-700 text-xs truncate max-w-[140px]">{j.company_name || "—"}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${typeBadge(j.job_type)}`}>
                        {j.job_type?.replace("_", "-") || "—"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-700 text-xs hidden md:table-cell truncate max-w-[120px]">
                      {j.location || "—"}
                    </td>
                    <td className="px-3 py-3 text-slate-600 text-xs hidden lg:table-cell">{fmt(j.created_at)}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <a href={`/jobs/${j.id}`} target="_blank" rel="noopener noreferrer"
                          className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-white text-xs rounded-lg transition-colors">
                          <ExternalLink className="h-3 w-3" />
                          <span className="hidden sm:inline">View</span>
                        </a>
                        <button onClick={() => setTarget(j)}
                          className="flex items-center gap-1 px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs rounded-lg transition-colors border border-red-500/20">
                          <Trash2 className="h-3 w-3" />
                          <span className="hidden sm:inline">Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
