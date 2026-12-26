import "server-only"
import { getViewer } from "@/lib/auth/server"

export function isAdminEmail(email?: string | null) {
  const allowed = (process.env.ADMIN_EMAILS || "tellitorg1@gmail.com").split(",").map(email => email.trim().toLowerCase())
  return Boolean(email && allowed.includes(email.trim().toLowerCase()))
}

export async function adminViewer() {
  const user = await getViewer()
  return isAdminEmail(user?.email) ? user : null
}
