import { redirect } from "next/navigation"
import { safeReturnTo } from "@/lib/auth/return-to"

export default async function Signup({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeReturnTo((await searchParams).next, "")
  redirect("/login?mode=join" + (next ? "&next=" + encodeURIComponent(next) : ""))
}
