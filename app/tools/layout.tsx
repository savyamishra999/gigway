import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import WorkspaceHeader from "@/components/layout/WorkspaceHeader"

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return <>
    <WorkspaceHeader tools />
    <div className="bg-brand-ivory px-4 pt-3">
      <div className="mx-auto max-w-3xl">
        <Link href="/auth/post-login" className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-indigo-700">
          <ArrowLeft className="size-4" aria-hidden="true" />Back to Dashboard
        </Link>
      </div>
    </div>
    {children}
  </>
}
