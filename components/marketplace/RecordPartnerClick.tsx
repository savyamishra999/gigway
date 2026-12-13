"use client"
import { useEffect } from "react"

export default function RecordPartnerClick({ slug }: { slug: string }) {
  useEffect(() => {
    const key = "gigway:offer-view:" + slug
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key,"1")
      fetch("/api/marketplace/partner-click/" + slug, { method: "POST", keepalive: true })
        .then(response => { if (!response.ok) sessionStorage.removeItem(key) })
        .catch(() => sessionStorage.removeItem(key))
    } catch {}
  }, [slug])
  return null
}
