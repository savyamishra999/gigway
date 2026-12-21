"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import VijoxPlayer from "@/components/social/VijoxPlayer"

async function voiceWav(recording: Blob) {
  const decoder = new AudioContext()
  try {
    const decoded = await decoder.decodeAudioData(await recording.arrayBuffer())
    const length = Math.min(480000, Math.floor(decoded.duration * 16000))
    if (!length) throw new Error("No audio was captured.")
    const resampler = new OfflineAudioContext(1, length, 16000)
    const source = resampler.createBufferSource()
    source.buffer = decoded
    source.connect(resampler.destination)
    source.start()
    const pcm = (await resampler.startRendering()).getChannelData(0)
    const bytes = new ArrayBuffer(44 + pcm.length * 2)
    const view = new DataView(bytes)
    const write = (offset: number, value: string) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)))
    write(0, "RIFF"); view.setUint32(4, bytes.byteLength - 8, true); write(8, "WAVEfmt ")
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
    view.setUint32(24, 16000, true); view.setUint32(28, 32000, true); view.setUint16(32, 2, true)
    view.setUint16(34, 16, true); write(36, "data"); view.setUint32(40, pcm.length * 2, true)
    pcm.forEach((sample, index) => view.setInt16(44 + index * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true))
    return new Blob([bytes], { type: "audio/wav" })
  } finally { await decoder.close() }
}

export default function SmartVoiceEditor({ owner, saved }: {
  owner: string; saved?: { duration_seconds: number; share_with_employers: boolean } | null
}) {
  const router = useRouter()
  const [recording, setRecording] = useState(false)
  const [working, setWorking] = useState(false)
  const [answer, setAnswer] = useState<Blob | null>(null)
  const [preview, setPreview] = useState("")
  const [revision, setRevision] = useState(0)
  const [share, setShare] = useState(saved?.share_with_employers ?? false)
  const [error, setError] = useState("")
  const recorder = useRef<MediaRecorder | null>(null)
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (stopTimer.current) clearTimeout(stopTimer.current)
      const active = recorder.current
      if (!active) return
      active.onstop = null
      if (active.state !== "inactive") active.stop()
      active.stream.getTracks().forEach(track => track.stop())
    }
  }, [])
  useEffect(() => {
    if (!answer) { setPreview(""); return }
    const url = URL.createObjectURL(answer)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [answer])

  async function record() {
    if (recorder.current?.state === "recording") { recorder.current.stop(); return }
    setError("")
    setWorking(true)
    let stream: MediaStream | undefined
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("Microphone recording is unavailable in this browser.")
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      if (!mounted.current) { stream.getTracks().forEach(track => track.stop()); return }
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4"].find(type => MediaRecorder.isTypeSupported(type))
      const next = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      recorder.current = next
      const chunks: Blob[] = []
      next.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      next.onstop = async () => {
        if (stopTimer.current) clearTimeout(stopTimer.current)
        next.stream.getTracks().forEach(track => track.stop())
        setRecording(false)
        setWorking(true)
        try {
          const wav = await voiceWav(new Blob(chunks, { type: next.mimeType }))
          if (mounted.current) setAnswer(wav)
        } catch {
          if (mounted.current) setError("The recording could not be decoded. Try again.")
        } finally { if (mounted.current) setWorking(false) }
      }
      next.start()
      stopTimer.current = setTimeout(() => { if (next.state === "recording") next.stop() }, 30000)
      setRecording(true)
    } catch {
      stream?.getTracks().forEach(track => track.stop())
      setError("Microphone access is unavailable.")
    } finally { if (mounted.current) setWorking(false) }
  }

  async function save(remove = false) {
    setWorking(true)
    setError("")
    const data = new FormData()
    if (remove) data.set("remove", "true")
    else if (answer) {
      data.set("audio", answer, "voice-intro.wav")
      data.set("share", String(share))
    } else data.set("share", String(share))
    try {
      const result = await fetch("/api/marketplace/smart-voice", { method: "POST", body: data })
      if (!result.ok) throw new Error("Voice intro could not be saved.")
      setAnswer(null)
      setRevision(revision + 1)
      router.refresh()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Voice intro could not be saved.")
    } finally { setWorking(false) }
  }

  const src = preview || (saved ? `/api/marketplace/smart-voice?owner=${owner}&v=${revision}` : "")
  return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
    <h2 className="font-bold">Smart Card voice intro</h2>
    <p className="text-sm text-slate-600">Record up to 30 seconds. Leave out phone numbers and email addresses.</p>
    {src && <VijoxPlayer key={src} src={src} duration={preview ? undefined : saved?.duration_seconds} name="Voice intro" />}
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={working} onClick={record} className="min-h-11 rounded-lg border px-3">{recording ? "Stop recording" : "Record voice intro"}</button>
      {answer && <button type="button" disabled={working || recording} onClick={() => setAnswer(null)} className="min-h-11 rounded-lg border px-3">Discard recording</button>}
      {saved && !answer && <button type="button" disabled={working || recording} onClick={() => save(true)} className="min-h-11 rounded-lg border px-3">Remove saved intro</button>}
    </div>
    {(answer || saved) && <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" checked={share} onChange={event => setShare(event.target.checked)} />
      Let employers play this intro when my contact-sharing consent is on.
    </label>}
    {(answer || (saved && saved.share_with_employers !== share)) && <button type="button" disabled={working || recording} onClick={() => save()} className="min-h-11 rounded-lg bg-indigo-700 px-3 font-semibold text-white">Save voice intro</button>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </section>
}
