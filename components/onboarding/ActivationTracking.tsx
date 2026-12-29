"use client"
import { useEffect, useRef } from "react"
import type { Journey, Stage } from "@/lib/onboarding/activation"

export function trackActivation(journey: Journey, stage: Exclude<Stage, "signed_in">) {
  void fetch("/api/activation", {
    method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
    body: JSON.stringify({ journey, stage }),
  }).catch(() => {})
}

export function ActivationView({ journey }: { journey: Journey }) {
  useEffect(() => { trackActivation(journey, "action_opened") }, [journey])
  return null
}

export function useTrackFormStart(journey: Journey) {
  const started = useRef(false)
  return () => {
    if (started.current) return
    started.current = true
    trackActivation(journey, "form_started")
  }
}
