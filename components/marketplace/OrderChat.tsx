"use client"
import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"

type Message = { id: string; side: "buyer" | "freelancer"; body: string; created_at: string }

export default function OrderChat({ orderId, realtime, guestTopic }: { orderId: string; realtime: boolean; guestTopic?: string }) {
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [side, setSide] = useState("")
  const [refresh, setRefresh] = useState(0)
  const endpoint = "/api/marketplace/order-chat/" + orderId

  useEffect(() => {
    if (!realtime && !guestTopic) return
    const db = createClient()
    const refreshMessages = () => setRefresh(value => value + 1)
    const channel = guestTopic ? db.channel(guestTopic).on("broadcast", { event: "refresh" }, refreshMessages)
      : db.channel("order-chat-" + orderId).on("postgres_changes", {
      event: "INSERT", schema: "public", table: "marketplace_order_messages", filter: "order_id=eq." + orderId,
    }, refreshMessages)
    channel.subscribe()
    return () => { void db.removeChannel(channel) }
  }, [orderId, realtime, guestTopic])

  useEffect(() => {
    const controller = new AbortController()
    let loading = false
    async function load() {
      if (loading || document.visibilityState !== "visible") return
      loading = true
      try {
        const response = await fetch(endpoint, { signal: controller.signal, cache: "no-store" })
        if (response.ok) {
          const chat = await response.json()
          if (!controller.signal.aborted) { setSide(chat.side); setMessages(chat.messages) }
        }
      } catch { /* A later refresh can recover from transient network errors. */ }
      finally { loading = false }
    }
    void load()
    const timer = window.setInterval(load, 4000)
    document.addEventListener("visibilitychange", load)
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", load) }
  }, [endpoint, refresh])

  return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
    <h2 className="text-xl font-bold">Order chat</h2>
    <div className="max-h-80 space-y-2 overflow-auto" aria-live="polite">
      {messages.map(message => <p key={message.id} className={"break-words rounded-xl p-3 text-sm " + (message.side === side ? "ml-8 bg-indigo-50" : "mr-8 bg-slate-100")}>
        <strong className="block capitalize">{message.side === side ? "You" : message.side}</strong>{message.body}
      </p>)}
    </div>
    <form className="space-y-2" onSubmit={async event => {
      event.preventDefault()
      if (!text.trim() || busy) return
      setBusy(true)
      setError("")
      try {
        const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: text }) })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error)
        setText("")
        setRefresh(value => value + 1)
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not send.") }
      finally { setBusy(false) }
    }}>
      <textarea aria-label="Order message" rows={2} maxLength={2000} value={text} onChange={event => setText(event.target.value)}
        className="w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900" placeholder="Write a message" />
      <button type="submit" disabled={!side || busy || !text.trim()} className="min-h-11 rounded-lg bg-indigo-700 px-4 font-bold text-white disabled:opacity-50">Send</button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  </section>
}
