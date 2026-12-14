import { loginForCurrent } from "@/lib/auth/server"
import { redirect } from "next/navigation"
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

  return (
    <div className="grid min-h-screen content-start bg-[#0A0A0F] md:grid-cols-[14rem_minmax(0,1fr)] md:content-stretch">
      <AdminSidebar />
      <div className="min-w-0">
        {children}
      </div>
    </div>
  )
}
