begin;
create function public.marketplace_job_apply_counts(p_jobs uuid[])
returns table(job_id uuid, applications bigint)
language sql stable security invoker set search_path=pg_catalog,public as $$
  select a.job_id,count(*) from public.job_applications a
  where a.job_id=any(p_jobs)
  group by a.job_id
$$;
revoke all on function public.marketplace_job_apply_counts(uuid[]) from public,anon,authenticated;
grant execute on function public.marketplace_job_apply_counts(uuid[]) to service_role;
notify pgrst,'reload schema';
commit;
