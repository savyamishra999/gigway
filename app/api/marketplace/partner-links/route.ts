export function POST() {
  return Response.json({ error: "Partner offers have been archived. Customers can book services directly." }, { status: 410 })
}
