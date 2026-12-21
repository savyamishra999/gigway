export default function UserCsvExport({ city = "", role = "", state = "", district = "" }: { city?: string; role?: string; state?: string; district?: string }) {
  return <form method="post" action="/api/admin/users/export" className="space-y-2">
    <input type="hidden" name="city" value={city} />
    <input type="hidden" name="role" value={role} />
    <input type="hidden" name="state" value={state} />
    <input type="hidden" name="district" value={district} />
    <button className="min-h-11 rounded-xl border border-indigo-400/50 px-4 py-2 text-sm font-bold text-indigo-700 hover:bg-indigo-500/10">Export Users CSV</button>
    <p className="text-xs text-slate-600">Mobile and email appear only for members opted in to WhatsApp outreach.</p>
  </form>
}
