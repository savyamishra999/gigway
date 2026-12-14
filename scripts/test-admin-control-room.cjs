const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const { moduleAt } = require('./test-makkhan-pass2.cjs')

async function testMetrics() {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table profiles(id int primary key, mobile_number text);
      create table orders(mode text, payment_status text, total_paise int, platform_fee_paise int);
      create table marketplace_hiring_orders(mode text, status text, amount_paise int, platform_fee_paise int);
      create table marketplace_purchases(mode text, status text, amount_paise int);
      create table utility_orders(mode text, status text, amount_paise int, product text);
      create table payout_requests(status text, amount_paise int);
      create table wallet_ledger(type text, state text, amount_paise int);
      insert into profiles values (1, '9000000000');
      insert into orders values ('live','paid',1000,100), ('live','refunded',10000,1000), ('test','paid',5000,500);
      insert into marketplace_hiring_orders values ('live','paid',8000,2000);
      insert into marketplace_purchases values ('live','paid',9900);
      insert into utility_orders values ('live','paid',29900,'professional_verified'), ('live','paid',4900,'resume_report');
      insert into payout_requests values ('pending',20000), ('completed',50000);
      insert into wallet_ledger values ('credit','hold',6000), ('credit','reversed',1000), ('withdrawal','hold',3000);
    `)
    await db.exec(readFileSync('supabase/migrations/20261214184913_admin_control_room.sql', 'utf8'))
    const [row] = (await db.query('select marketplace_admin_overview() as totals')).rows
    assert.deepEqual(row.totals, { gross_paise: 48800, commission_paise: 2100, pending_paise: 20000, hold_paise: 6000 })
    await db.exec('set role authenticated')
    await assert.rejects(db.query('select marketplace_admin_overview()'), /permission denied/)
    await db.exec('reset role')
    await db.exec("update profiles set whatsapp_outreach_opt_in_at=now(); update profiles set mobile_number='9000000001'")
    const [profile] = (await db.query('select whatsapp_outreach_opt_in_at from profiles')).rows
    assert.equal(profile.whatsapp_outreach_opt_in_at, null)
  } finally { await db.close() }
}

async function testExport() {
  const request = origin => new Request('https://gigway.test/api/admin/users/export', {
    method: 'POST', body: new URLSearchParams({ city: 'Lucknow', role: 'employer' }), headers: { origin },
  })
  let admin = false, reads = 0
  const filters = []
  const query = {
    select() { reads++; return this },
    order() { return this },
    limit() { return this },
    eq(...args) { filters.push(args); return this },
    then(resolve) {
      resolve({ data: [
        { id: '1', full_name: '=Untrusted', city: 'Lucknow', mobile_number: '9000000000', email: 'hidden@example.test' },
        { id: '2', full_name: 'Opted In', city: 'Lucknow', mobile_number: '9000000001', contact_email: 'allowed@example.test', whatsapp_outreach_opt_in_at: '2026-12-15' },
      ] })
    },
  }
  const { POST } = moduleAt('app/api/admin/users/export/route.ts', {
    '@/lib/admin/access': { adminViewer: async () => admin },
    '@/lib/onboarding/server': { onboardingDb: () => ({ from: () => query }) },
    '@/lib/onboarding/roles': moduleAt('lib/onboarding/roles.ts', {}),
  }, { Response, URL })
  assert.equal((await POST(request('https://gigway.test'))).status, 403)
  admin = true
  assert.equal((await POST(request('https://elsewhere.test'))).status, 403)
  assert.equal(reads, 0)
  const response = await POST(request('https://gigway.test'))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(filters, [['city', 'Lucknow'], ['active_role', 'employer']])
  const csv = await response.text()
  assert.match(csv, /"'=Untrusted","","","Lucknow","No"/)
  assert.match(csv, /"9000000001","allowed@example.test","Lucknow","Yes"/)
  assert.doesNotMatch(csv, /hidden@example|9000000000/)
}

async function testBadge() {
  const updates = [], notices = []
  const query = {
    update(change) { updates.push(change); return this },
    eq() { return this }, or() { return this }, select() { return this },
    async maybeSingle() { return { data: { id: 'user' } } },
    async insert(notice) { notices.push(notice); return { error: null } },
  }
  const { POST } = moduleAt('app/api/admin/grant-badge/route.ts', {
    '@/lib/admin/access': { adminViewer: async () => true },
    '@/lib/onboarding/server': { onboardingDb: () => ({ from: () => query }) },
    '@/lib/marketplace/applications': { uuid: value => value === 'mock-user' },
  }, { Response, URL })
  for (const revoke of [false, true]) {
    const response = await POST(new Request('https://gigway.test/api/admin/grant-badge', {
      method: 'POST', headers: { origin: 'https://gigway.test' }, body: JSON.stringify({ userId: 'mock-user', revoke }),
    }))
    assert.equal(response.status, 200)
    assert.equal((await response.json()).verified, !revoke)
  }
  assert.deepEqual(JSON.parse(JSON.stringify(updates)), [
    { is_verified: true, verification_status: 'approved' },
    { is_verified: false, verification_status: 'revoked' },
  ])
  assert.equal(notices.length, 1)
}

Promise.all([testMetrics(), testExport(), testBadge()])
  .then(() => console.log('PASS admin ledger totals, execute permissions, consent reset, protected CSV and spreadsheet escaping'))
  .catch(error => { console.error(error); process.exitCode = 1 })
