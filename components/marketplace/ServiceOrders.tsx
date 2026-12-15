import { onboardingDb } from "@/lib/onboarding/server"
import ServiceOrderAction from "./ServiceOrderAction"
import Link from "next/link"
import { surface, StatusBadge } from "./WorkspaceUI"

export default async function ServiceOrders({ owner, seller }: { owner: string; seller: boolean }) {
  const db = onboardingDb()
  const [{ data, error }, paid] = await Promise.all([
    db.from("marketplace_service_orders").select("id,status,deliverable,quoted_price,gigs(title)")
      .eq(seller ? "seller_id" : "buyer_id", owner).order("created_at", { ascending: false }).limit(50),
    db.from("orders").select("id,work_status,payment_status,total_paise").eq(seller ? "freelancer_id" : "buyer_user_id",owner)
      .eq("mode","live").neq("payment_status","pending").order("created_at",{ascending:false}).limit(50),
  ])
  return <section className="space-y-3"><h2 className="text-xl font-bold">{seller ? "Service orders" : "Booked services"}</h2>
    {paid.data?.map(order => <article className={`${surface} space-y-2`} key={order.id}>
      <Link className="font-bold underline" href={"/checkout/order/"+order.id}>View paid order</Link>
      <div className="flex flex-wrap items-center gap-2"><p className="font-bold">₹{(Number(order.total_paise)/100).toLocaleString("en-IN")}</p><StatusBadge value={order.payment_status} />{order.work_status && <StatusBadge value={order.work_status} />}</div>
    </article>)}
    {error ? <p role="alert">Orders couldn’t be loaded.</p> : !data.length && !paid.data?.length ? <p>No service orders yet.</p> : data.map(order => {
      const gig = Array.isArray(order.gigs) ? order.gigs[0] : order.gigs
      return <article className={`${surface} space-y-2`} key={order.id}>
        <h3 className="font-bold">{gig?.title || "Service"}</h3>
        <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">₹{Number(order.quoted_price).toLocaleString("en-IN")} quoted</p><StatusBadge value={order.status} /></div>
        {order.deliverable && <p className="whitespace-pre-wrap break-words">{order.deliverable}</p>}
        {seller && order.status === "requested" && <div className="flex gap-3"><ServiceOrderAction id={order.id} action="active" label="Accept order" /><ServiceOrderAction id={order.id} action="declined" label="Decline" /></div>}
        {seller && order.status === "active" && <ServiceOrderAction id={order.id} action="delivered" label="Submit deliverable" />}
        {!seller && order.status === "delivered" && <ServiceOrderAction id={order.id} action="approved" label="Approve delivery" />}
      </article>
    })}
  </section>
}
