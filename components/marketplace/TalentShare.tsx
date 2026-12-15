"use client"

import { useEffect, useState } from "react"
import { ReferralShare } from "./ReferralShare"

export default function TalentShare({ href }: { href: string }) {
  const [url, setUrl] = useState("")
  useEffect(() => setUrl(new URL(href, window.location.origin).href), [href])
  return <div className="space-y-2">
    {url && <ReferralShare url={url} title="View this masked freelancer portfolio on GigWay:" poster={null} />}
    <a className="text-sm font-semibold text-indigo-700 underline" href={href}>Open masked portfolio</a>
  </div>
}
