"use client"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import IndiaLocationSelect from "@/components/marketplace/IndiaLocationSelect"
import PurchaseButton from "@/components/marketplace/PurchaseButton"
import { trackActivation, useTrackFormStart } from "@/components/onboarding/ActivationTracking"

type ApplyProps = ({ job: string; referral?: string; smart?: boolean } | { project: string }) & {
  hasMobile?: boolean; hasDistrict?: boolean; extraApplyEnabled?: boolean; autoOpen?: boolean; internship?: boolean
}

export default function ApplicationActions(props: ApplyProps | { id: string; status: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [recording, setRecording] = useState(false)
  const [audio, setAudio] = useState<Blob | null>(null)
  const [preview, setPreview] = useState("")
  const [showPack, setShowPack] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const applyDialog = useRef<HTMLDialogElement>(null)
  const packDialog = useRef<HTMLDialogElement>(null)
  const journey = "project" in props ? "apply_project" : "internship" in props && props.internship ? "apply_internship" : "apply_job"
  const startForm = useTrackFormStart(journey)
  useEffect(() => { if (showPack) packDialog.current?.showModal() }, [showPack])
  const autoOpen = "autoOpen" in props && props.autoOpen
  useEffect(() => {
    if (autoOpen && !applyDialog.current?.open) {
      applyDialog.current?.showModal()
      trackActivation(journey, "action_opened")
    }
  }, [autoOpen, journey])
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
  const apply = !("id" in props)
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
    if (apply) startForm()
    setBusy(true)
    setError("")
    try {
      const form = formRef.current ? new FormData(formRef.current) : new FormData()
      if ("job" in props) form.append("job", props.job)
      if ("project" in props) form.append("project", props.project)
      if ("job" in props && props.referral) form.append("referral", props.referral)
      if (audio?.size) form.append("audio", audio, "intro.webm")
      const response = await fetch("project" in props ? "/api/proposals" : apply ? "/api/marketplace/apply" : "/api/marketplace/application-status", {
        method: "POST", headers: apply ? undefined : { "Content-Type": "application/json" },
        body: "id" in props ? JSON.stringify({ id: props.id, status }) : form,
        signal: AbortSignal.timeout(15000),
      })
      if (response.status === 402 && apply) { trackActivation(journey, "save_failed"); setShowPack(true); return }
      if (!response.ok) throw new Error((await response.json()).error)
      if (apply) trackActivation(journey, "save_succeeded")
      applyDialog.current?.close()
      router.refresh()
    } catch (failure) {
      if (apply) trackActivation(journey, "save_failed")
      setError(failure instanceof Error ? failure.message : "Could not save.")
    } finally { setBusy(false) }
  }
  return <div className="mt-2">
    {apply ? <>
      <button type="button" onClick={() => { applyDialog.current?.showModal(); trackActivation(journey, "action_opened") }} className="w-full rounded-lg bg-brand-indigo px-4 py-2 font-bold text-white">Apply</button>
      <dialog ref={applyDialog} aria-label="Send application" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-5 text-slate-900 backdrop:bg-slate-950/50">
      <form ref={formRef} className="space-y-3" onChange={startForm} onSubmit={event => { event.preventDefault(); if (!busy && !recording) void submit() }}>
      <div className="flex items-center justify-between gap-2"><h2 className="font-bold">Send application</h2>
        <button type="button" onClick={() => applyDialog.current?.close()} className="min-h-10 px-2 text-sm font-semibold text-indigo-700">Close</button></div>
      {!props.hasMobile && <label className="block text-sm font-semibold">Mobile number
        <input name="mobile" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} autoComplete="tel-national" required className="mt-1 block w-full rounded-lg border bg-white p-2 text-slate-900" />
      </label>}
      {!props.hasDistrict && <IndiaLocationSelect />}
      {"job" in props && <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="share_mobile" value="yes" className="mt-1" />
        Allow this employer to unlock my phone number for hiring.
      </label>}
      <button type="button" disabled={busy} onClick={record} className="block rounded-lg border px-3 py-2">{recording ? "Stop recording" : "Record voice intro (optional, 30 seconds)"}</button>
      {audio && preview && <div className="flex flex-wrap gap-2"><audio controls preload="metadata" src={preview} className="max-w-full" /><button type="button" onClick={() => setAudio(null)}>Remove recording</button></div>}
      <button type="submit" disabled={busy || recording} className="w-full rounded-lg bg-brand-indigo px-4 py-2 font-bold text-white">{busy ? "Sending application..." : "Apply"}</button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
    </dialog></>
      : <label>Application status <select value={props.status} disabled={busy} onChange={event => submit(event.target.value)} className="rounded-lg border p-2">
        {!["applied","viewed","shortlisted","interview","joined","rejected"].includes(props.status) && <option>{props.status}</option>}
        {["applied","viewed","shortlisted","interview","joined","rejected"].map(status => <option key={status}>{status}</option>)}
      </select></label>}
    {!apply && error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {apply && showPack && <dialog ref={packDialog} onClose={() => setShowPack(false)} aria-labelledby="extra-apply-title" className="m-auto w-[calc(100%-2rem)] max-w-md space-y-3 rounded-2xl bg-white p-5 text-slate-900 backdrop:bg-slate-950/50">
      <h2 id="extra-apply-title" className="text-lg font-bold">Unlock 5 Extra Applies — ₹149</h2>
      <p className="text-sm">2 free applies used this month. Add 5 more (~₹30 each) to reach 7 openings.</p>
      <p className="text-sm">Applying to 7 matching roles or projects instead of 2 gives more employers a chance to hear your 30-second voice intro and call you back.</p>
      <p className="text-sm">Credits never expire. If an employer closes the role or doesn’t view your application in 7 days, your credit returns automatically.</p>
      <PurchaseButton product="extra_apply_5" enabled={props.extraApplyEnabled === true} label="Continue to Razorpay" />
      {!props.extraApplyEnabled && <p role="status" className="text-sm">Checkout is currently unavailable.</p>}
      <button type="button" onClick={() => packDialog.current?.close()} className="min-h-10 px-2 text-sm font-semibold text-indigo-700">Close</button>
    </dialog>}
  </div>
}
