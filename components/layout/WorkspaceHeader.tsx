import { isAdminEmail } from "@/lib/admin/access"
import ModernNavbar from "@/components/layout/ModernNavbar"
import { getViewer } from "@/lib/auth/server"
import { readSetup, setupDestination } from "@/lib/onboarding/server"

export default async function WorkspaceHeader({ tools = false }: { tools?: boolean }) {
  const user = await getViewer()
  if (isAdminEmail(user?.email)) return <ModernNavbar scope={tools ? "tools" : "workspace"} workspaceHref="/admin" />
  const profile = user ? await readSetup(user.id) : null
  const destination = setupDestination(profile)
  return <ModernNavbar scope={tools ? "tools" : "workspace"}
    workspaceHref={destination.startsWith("/dashboard") ? destination : user ? "/dashboard" : undefined} />
}
