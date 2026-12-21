import Link from "next/link"
import ServiceOrders from "@/components/marketplace/ServiceOrders"
import { setupViewer } from "@/lib/onboarding/server"

export default async function OrdersPage() {
  const { user } = await setupViewer()
  return <main className="min-h-screen bg-slate-50 px-4 py-6 pb-28 text-slate-900">
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Orders</h1>
        <Link href="/messages" className="font-semibold text-indigo-700">Chats</Link>
      </header>
      <ServiceOrders owner={user.id} seller={false} />
      <ServiceOrders owner={user.id} seller />
    </div>
  </main>
}
