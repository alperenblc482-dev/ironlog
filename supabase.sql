begin;
create table public.ironlog_profiles (
  owner uuid primary key default auth.uid() references auth.users on delete cascade,
  revision bigint not null default 1,
  program text not null check (program in ('alperen','ece')),
  data jsonb not null
);
create table public.ironlog_shares (
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  viewer uuid not null references auth.users on delete cascade,
  primary key(owner,viewer), check(owner<>viewer)
);
create table public.ironlog_workouts (
  owner uuid not null references public.ironlog_profiles on delete cascade,
  session_id bigint not null, finished bigint not null, day text not null, exercises jsonb not null,
  primary key(owner,session_id)
);
alter table public.ironlog_profiles enable row level security;
alter table public.ironlog_shares enable row level security;
alter table public.ironlog_workouts enable row level security;
revoke all on public.ironlog_profiles, public.ironlog_shares, public.ironlog_workouts from public,anon,authenticated;
grant select,insert,update on public.ironlog_profiles to authenticated;
grant select,insert,delete on public.ironlog_shares to authenticated;
grant select on public.ironlog_workouts to authenticated;
create policy own_profile on public.ironlog_profiles for all to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
create policy read_share on public.ironlog_shares for select to authenticated using(owner=auth.uid() or viewer=auth.uid());
create policy add_share on public.ironlog_shares for insert to authenticated with check(owner=auth.uid());
create policy remove_share on public.ironlog_shares for delete to authenticated using(owner=auth.uid());
create policy read_workout on public.ironlog_workouts for select to authenticated using(owner=auth.uid() or exists (
 select 1 from public.ironlog_shares s where s.owner=ironlog_workouts.owner and s.viewer=auth.uid()
));
-- Publish only exercise identifiers, set weights and reps. Private fields stay in the owner's snapshot.
create function public.ironlog_project_workouts() returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from public.ironlog_workouts where owner=new.owner;
  insert into public.ironlog_workouts(owner,session_id,finished,day,exercises)
  select new.owner,(h->>'id')::bigint,(h->>'date')::bigint,h->>'day',
    (select coalesce(jsonb_agg(jsonb_build_object('id',e->>'id','sets',
      (select coalesce(jsonb_agg(jsonb_build_object('kg',s->'kg','reps',s->'reps')),'[]') from jsonb_array_elements(e->'sets') s))),'[]')
      from jsonb_array_elements(h->'exercises') e)
  from jsonb_array_elements(new.data->'history') h;
  return new;
end $$;
revoke all on function public.ironlog_project_workouts() from public,anon,authenticated;
create trigger publish_workouts after insert or update of data on public.ironlog_profiles
for each row execute function public.ironlog_project_workouts();
commit;
