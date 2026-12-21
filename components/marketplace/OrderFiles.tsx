"use client"
import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"

export default function OrderFiles({ orderId, canUpload }: { orderId: string; canUpload: boolean }) {
  const [files, setFiles] = useState<string[]>([])
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const endpoint = "/api/marketplace/order-files/" + orderId

  useEffect(() => {
    const abort = new AbortController()
    fetch(endpoint, { cache: "no-store", signal: abort.signal })
      .then(async response => {
        if (response.ok && !abort.signal.aborted) setFiles((await response.json()).files)
      }).catch(() => {})
    return () => abort.abort()
  }, [endpoint, revision])

  return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
    <h2 className="font-bold">Delivery attachments</h2>
    {!files.length && <p className="text-sm text-slate-600">No files attached.</p>}
    {files.map(file => <button type="button" key={file} className="block break-all text-left text-sm font-semibold text-indigo-700 underline"
      onClick={async () => {
        try {
          const response = await fetch(endpoint + "?download=" + encodeURIComponent(file), { cache: "no-store" })
          if (!response.ok) throw Error()
          window.location.assign((await response.json()).url)
        } catch { setError("The attachment could not be downloaded.") }
      }}>{file.slice(37)}</button>)}
    {canUpload && <label className="block text-sm font-semibold">Add an attachment under 10 MB
      <input type="file" className="mt-1 block max-w-full" disabled={busy} accept=".pdf,.zip,.jpg,.jpeg,.png,.webp,.txt" onChange={async event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ""
        if (!file) return
        setBusy(true)
        setError("")
        try {
          const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: file.name, type: file.type, size: file.size }) })
          const result = await response.json()
          if (!response.ok) throw Error(result.error)
          const upload = await createClient().storage.from("marketplace-order-files")
            .uploadToSignedUrl(result.path, result.token, file, { contentType: file.type })
          if (upload.error) throw Error("Upload failed. Please try again.")
          setRevision(value => value + 1)
        } catch (cause) { setError(cause instanceof Error ? cause.message : "Upload failed.") }
        finally { setBusy(false) }
      }} />
    </label>}
    {busy && <p role="status" className="text-sm">Uploading attachment...</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </section>
}
