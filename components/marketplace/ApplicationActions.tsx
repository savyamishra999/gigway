"use client"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"

export default function ApplicationActions(props: { job: string; referral?: string; smart?: boolean } | { id: string; status: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [recording, setRecording] = useState(false)
  const [audio, setAudio] = useState<Blob | null>(null)
  const [preview, setPreview] = useState("")
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!audio) return
    const url = URL.createObjectURL(audio)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [audio])
  useEffect(() => () => {
    if (timeout.current) clearTimeout(timeout.current)
    if (recorder.current) recorder.current.onstop = null
    stream.current?.getTracks().forEach(track => track.stop())
  }, [])
  const router = useRouter()
  const apply = "job" in props
  async function record() {
    if (recorder.current?.state === "recording") { recorder.current.stop(); return }
    setError("")
    setRecording(true)
    try {
      if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) throw new Error("This browser cannot record WebM audio. You can still apply without a voice intro.")
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true })
      const next = new MediaRecorder(stream.current, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 64000 })
      const chunks: Blob[] = []
      recorder.current = next
      next.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      next.onstop = () => {
        if (timeout.current) clearTimeout(timeout.current)
        stream.current?.getTracks().forEach(track => track.stop())
        setAudio(new Blob(chunks, { type: "audio/webm" }))
        setRecording(false)
      }
      next.start()
      timeout.current = setTimeout(() => { if (next.state === "recording") next.stop() }, 30000)
    } catch (failure) {
      stream.current?.getTracks().forEach(track => track.stop())
      setRecording(false)
      setError(failure instanceof Error ? failure.message : "Microphone access unavailable.")
    }
  }
  async function submit(status?: string) {
    setBusy(true)
    setError("")
    try {
      const form = new FormData()
      if ("job" in props) form.append("job", props.job)
      if ("job" in props && props.referral) form.append("referral", props.referral)
      if (audio?.size) form.append("audio", audio, "intro.webm")
      const response = await fetch(apply ? "/api/marketplace/apply" : "/api/marketplace/application-status", {
        method: "POST", headers: apply ? undefined : { "Content-Type": "application/json" },
        body: "job" in props ? form : JSON.stringify({ id: props.id, status }),
        signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) throw new Error((await response.json()).error)
      router.refresh()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save.")
    } finally { setBusy(false) }
  }
  return <div className="mt-2">
    {apply ? <div className="space-y-2">
      <button type="button" disabled={busy} onClick={record} className="block rounded-lg border px-3 py-2">{recording ? "Stop recording" : "Record voice intro (optional, 30 seconds)"}</button>
      {audio && preview && <div className="flex flex-wrap gap-2"><audio controls preload="metadata" src={preview} className="max-w-full" /><button type="button" onClick={() => setAudio(null)}>Remove recording</button></div>}
      <button disabled={busy || recording} onClick={() => submit()} className="rounded-lg bg-brand-indigo px-4 py-2 font-bold text-white">{props.smart ? "Apply with Smart Card" : "Apply with saved resume"}</button>
    </div>
      : <label>Application status <select value={props.status} disabled={busy} onChange={event => submit(event.target.value)} className="rounded-lg border p-2">
        {!["applied","viewed","shortlisted","interview","joined","rejected"].includes(props.status) && <option>{props.status}</option>}
        {["applied","viewed","shortlisted","interview","joined","rejected"].map(status => <option key={status}>{status}</option>)}
      </select></label>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </div>
}
