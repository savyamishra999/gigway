import { loginForCurrent } from "@/lib/auth/server"
import { redirect } from "next/navigation"
import { headers } from "next/headers"
import { createClient } from "@/lib/supabase/server"
import AdminSidebar from "@/components/admin/AdminSidebar"

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "tellitorg1@gmail.com")
  .split(",")
  .map(e => e.trim().toLowerCase())

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect(await loginForCurrent("/admin"))
  if (!ADMIN_EMAILS.includes((user.email ?? "").toLowerCase())) redirect("/dashboard")

  const headersList = await headers()
  const pathname = headersList.get("x-pathname") || "/admin"

  return (
    <div className="min-h-screen bg-[#0A0A0F] flex">
      <AdminSidebar pathname={pathname} />
      <main className="min-w-0 flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] md:ml-56 md:pb-0">
        {children}
      </main>
    </div>
  )
}
