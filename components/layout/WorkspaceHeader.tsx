import { Suspense } from "react"
import ModernNavbar from "@/components/layout/ModernNavbar"
import WorkspaceNavigation from "@/components/layout/WorkspaceNavigation"
import { getViewer } from "@/lib/auth/server"
import { readSetup, setupDestination } from "@/lib/onboarding/server"
import { isRole } from "@/lib/onboarding/roles"

export default async function WorkspaceHeader({ tools = false }: { tools?: boolean }) {
  const user = await getViewer()
  const profile = user ? await readSetup(user.id) : null
  const destination = setupDestination(profile)
  const role = destination.startsWith("/dashboard/") && isRole(profile?.active_role) ? profile.active_role : null
  return <ModernNavbar moment={null} scope={tools ? "tools" : "workspace"}
    workspaceHref={role ? destination : "/dashboard"}
    workspaceNavigation={role && <Suspense><WorkspaceNavigation role={role} /></Suspense>} />
}
