const { PGlite } = require('@electric-sql/pglite');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const db = new PGlite();
  const id = '00000000-0000-0000-0000-000000000001';
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
    create table storage.objects(bucket_id text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select,insert on storage.objects to authenticated;
    create policy legacy_storage on storage.objects for all to authenticated using(true) with check(true);
    create table public.profiles(id uuid primary key,username text,full_name text,profile_completed boolean,is_banned boolean);
    grant select on public.profiles to public;
    grant update on public.profiles to authenticated;
    insert into public.profiles values ('${id}','legacy','Legacy User',true,false);
  `);
  await db.exec(fs.readFileSync('supabase/migrations/20261213185321_marketplace_onboarding.sql','utf8'));
  const run = (q, p) => db.query(q,p).then(r=>r.rows);
  assert.deepEqual(await run('select username,active_role,onboarding_completed,profile_completed from profiles'), [
    { username:'legacy', active_role:'freelancer', onboarding_completed:false, profile_completed:true },
  ]);
  await db.exec('set role authenticated');
  assert.equal((await run('select username from profiles'))[0].username,'legacy');
  await assert.rejects(run('select mobile_number from profiles'), /permission denied/);
  await assert.rejects(run("update profiles set unlocked_roles='{employer}'"), /permission denied/);
  await assert.rejects(run("insert into storage.objects values ('marketplace-onboarding')"), /row-level security/);
  await assert.rejects(run("select marketplace_set_role($1,'employer','{}')",[id]), /permission denied/);
  await db.exec('reset role; set role service_role');
  const setRole = (role,data) => run('select marketplace_set_role($1,$2,$3) as saved',[id,role,data]).then(rows=>rows[0].saved);
  assert.equal(await setRole('employer', {}),false);
  await run("update profiles set mobile_number='9876543210',city='Lucknow' where id=$1",[id]);
  assert.equal(await setRole('employer',null),false);
  assert.equal(await setRole('employer',{entity:'Company'}),true);
  assert.equal(await setRole('freelancer',{rate:500}),true);
  assert.equal(await setRole('employer',{entity:'Individual'}),false);
  assert.equal(await setRole('employer',null),true);
  const [profile] = await run('select active_role,unlocked_roles,role_metadata,onboarding_completed from profiles');
  assert.deepEqual(profile,{active_role:'employer',unlocked_roles:['employer','freelancer'],role_metadata:{employer:{entity:'Company'},freelancer:{rate:500}},onboarding_completed:true});
  await db.close();
  console.log('PASS legacy backfill, client privacy, private storage, role unlock and switch');
})().catch(error => { console.error(error); process.exitCode=1; });
