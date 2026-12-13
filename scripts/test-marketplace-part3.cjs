const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
const { moduleAt } = require('./test-makkhan-pass2.cjs');

(async () => {
  const { filterListings, parseListingFilter, listingLocation } = moduleAt('lib/marketplace/filter.ts', {});
  const recorded = [];
  const query = { eq(key, value) { recorded.push([key, value]); return this; } };
  filterListings(query, parseListingFilter({ mode: 'local', city: ' Lucknow ' }));
  assert.deepEqual(recorded, [['work_mode','local'],['target_city','Lucknow']]);
  assert.equal(listingLocation({ work_mode: 'local', target_city: '   ' }), null);

  const db = new PGlite();
  const owner = '00000000-0000-0000-0000-000000000001';
  const applicant = '00000000-0000-0000-0000-000000000002';
  const other = '00000000-0000-0000-0000-000000000003';
  const job = '00000000-0000-0000-0000-000000000004';
  const existing = '00000000-0000-0000-0000-000000000005';
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
    create table storage.objects(bucket_id text);
    alter table storage.objects enable row level security;
    create table profiles(id uuid primary key, role_metadata jsonb default '{}', is_banned boolean default false, unlocked_roles text[] default '{}');
    create table jobs(id uuid primary key, client_id uuid, poster_id uuid, status text);
    create table gigs(id uuid primary key, status text, freelancer_id uuid);
    create table job_applications(id uuid primary key default gen_random_uuid(),job_id uuid not null,applicant_id uuid not null,status text default 'pending',updated_at timestamp,unique(job_id,applicant_id));
    insert into profiles(id) values ('${owner}'),('${applicant}'),('${other}');
    update profiles set unlocked_roles='{job_seeker}',role_metadata='{"job_seeker":{"resumePath":"${applicant}/resume.pdf"}}' where id='${applicant}';
    insert into jobs values ('${job}','${owner}','${owner}','active');
    insert into job_applications(id,job_id,applicant_id) values ('${existing}','${job}','${other}');
  `);
  await db.exec(fs.readFileSync('supabase/migrations/20261213191910_marketplace_work_modes.sql','utf8'));
  const queryDb = async (sql, params) => (await db.query(sql, params)).rows;
  const [legacy] = await queryDb('select id,status from job_applications');
  assert.deepEqual(legacy,{id:existing,status:'applied'});
  await assert.rejects(queryDb("update jobs set work_mode='local'"), /city_required/);
  await db.exec('set role authenticated');
  await assert.rejects(queryDb('select * from marketplace_application_files'), /permission denied/);
  await assert.rejects(queryDb('select marketplace_apply_with_resume($1,$2)',[applicant,job]), /permission denied/);
  await db.exec('reset role');
  const [{ id }] = await queryDb('select marketplace_apply_with_resume($1,$2) as id',[applicant,job]);
  assert.ok(id);
  assert.equal((await queryDb('select resume_path from marketplace_application_files where application_id=$1',[id]))[0].resume_path, applicant+'/resume.pdf');
  await assert.rejects(queryDb('select marketplace_apply_with_resume($1,$2)',[applicant,job]), /duplicate key/);
  assert.equal((await queryDb("select marketplace_update_application($1,$2,'joined') as saved",[other,id]))[0].saved,false);
  assert.equal((await queryDb("select marketplace_update_application($1,$2,'joined') as saved",[owner,id]))[0].saved,true);
  await queryDb("insert into gig_partner_links(partner_id,item_id,item_type,base_price,custom_margin,slug) values ($1,$2,'service',500,200,'example-offer')",[owner,job]);
  await queryDb("select marketplace_record_partner_click('example-offer')");
  assert.deepEqual(await queryDb('select final_price,clicks from gig_partner_links'),[{final_price:'700.00',clicks:1}]);
  const [{ id: service }] = await queryDb("insert into gigs(id,status) values(gen_random_uuid(),'active') returning id");
  const [{ id: order }] = await queryDb("insert into marketplace_service_orders(service_id,buyer_id,seller_id,quoted_price) values($1,$2,$3,700) returning id",[service,owner,applicant]);
  const transition = async (actor, status, notes = null) => (
    await queryDb("select marketplace_order_transition($1,$2,$3,$4) as saved",[actor,order,status,notes])
  )[0].saved;
  assert.equal(await transition(other,'active'),false);
  assert.equal(await transition(owner,'approved'),false);
  assert.equal(await transition(applicant,'active'),true);
  assert.equal(await transition(applicant,'delivered',''),false);
  assert.equal(await transition(applicant,'delivered','Delivered the design.'),true);
  assert.equal(await transition(applicant,'approved'),false);
  assert.equal(await transition(owner,'approved'),true);
  assert.equal(await transition(owner,'approved'),false);
  await db.exec(fs.readFileSync('supabase/migrations/20261213194559_marketplace_payments_wallet.sql','utf8'));
  assert.equal((await queryDb('select count(*)::int as n from profiles where allow_recruiter_unlock'))[0].n,0);
  const [{id:paidOrder}] = await queryDb(`insert into orders(buyer_name,buyer_phone,buyer_email,buyer_user_id,guest_token_hash,service_id,
    freelancer_id,partner_id,base_paise,margin_paise,razorpay_order_id,mode)
    values('Client','9000000000','client@example.invalid',$1,'hash',$2,$3,$4,50000,20000,'order_test1','live') returning id`,
  [owner,service,applicant,other]);
  const settle=async refunded=>queryDb("select marketplace_capture_order($1,'order_test1','pay_test1',70000,$2) as status",[paidOrder,refunded]);
  assert.equal((await settle(false))[0].status,'paid');
  assert.equal((await settle(false))[0].status,'paid');
  assert.equal((await queryDb('select count(*)::int as n from wallet_ledger where order_id=$1',[paidOrder]))[0].n,2);
  assert.deepEqual((await queryDb("select marketplace_wallet_balance($1) as balance",[applicant]))[0].balance,{hold:45000,available:0});
  assert.equal((await queryDb("select marketplace_withdraw($1,20000) as id",[applicant]))[0].id,null);
  await queryDb("select marketplace_order_work($1,$2,null,'delivered','Delivered')",[applicant,paidOrder]);
  const [{approved}]=await queryDb("select marketplace_order_work(null,$1,'hash','approved',null) as approved",[paidOrder]);
  assert.equal(approved,true);
  await queryDb("update profiles set upi_id='seller@example' where id=$1",[applicant]);
  const [{id:payout}]=await queryDb("select marketplace_withdraw($1,20000) as id",[applicant]);
  assert.ok(payout);
  assert.equal((await queryDb("select marketplace_withdraw($1,30000) as id",[applicant]))[0].id,null);
  assert.equal((await settle(true))[0].status,'refunded');
  assert.equal((await settle(false))[0].status,'refunded');
  assert.equal((await queryDb("select marketplace_finish_payout($1,'UTR12345',false) as paid",[payout]))[0].paid,false);
  assert.equal((await queryDb("select marketplace_finish_payout($1,null,true) as rejected",[payout]))[0].rejected,true);
  const [{id:blast}]=await queryDb("insert into marketplace_purchases(owner_id,product,mode,consent_at,checkout_order) values($1,'cv_blast','live',now(),'order_blast') returning id",[applicant]);
  await queryDb("select marketplace_set_purchase($1,'order_blast','pay_blast',9900,false)",[blast]);
  assert.equal((await queryDb("select allow_recruiter_unlock from profiles where id=$1",[applicant]))[0].allow_recruiter_unlock,false);
  await db.close();
  console.log('PASS marketplace migration, owner checks, order state, duplicate capture, refund reversal, payout balance and consent default');
})().catch(error => { console.error(error); process.exitCode=1; });
