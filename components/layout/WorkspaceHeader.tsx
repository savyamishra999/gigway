import { isAdminEmail } from "@/lib/admin/access"
import ModernNavbar from "@/components/layout/ModernNavbar"
import { getViewer } from "@/lib/auth/server"
import { readSetup, setupDestination } from "@/lib/onboarding/server"
import { isRole } from "@/lib/onboarding/roles"

export default async function WorkspaceHeader({ tools = false }: { tools?: boolean }) {
  const user = await getViewer()
  if (isAdminEmail(user?.email)) return <ModernNavbar scope={tools ? "tools" : "workspace"} workspaceHref="/admin" />
  const profile = user ? await readSetup(user.id) : null
  const destination = setupDestination(profile)
  const role = destination.startsWith("/dashboard/") && isRole(profile?.active_role) ? profile.active_role : null
  return <ModernNavbar scope={tools ? "tools" : "workspace"}
    workspaceHref={role ? destination : undefined} />
}
