import Link from "next/link"
import { redirect } from "next/navigation"
import { getViewer } from "@/lib/auth/server"

export default async function HomePage() {
  if (await getViewer()) redirect("/auth/post-login")
  return <main className="min-h-screen bg-brand-ivory px-4 py-20 text-center">
    <h1 className="text-h1 font-extrabold text-brand-midnight">Your next opportunity starts here.</h1>
    <Link href="/login?mode=join" className="mt-6 inline-block rounded-xl bg-brand-indigo px-5 py-3 font-bold text-white">Join GigWay</Link>
  </main>
}
