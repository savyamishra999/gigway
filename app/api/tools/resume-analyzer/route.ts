export function POST() {
  return Response.json({ error: "New resume reports have been retired. Saved reports are available in your account." }, { status: 410 })
}
