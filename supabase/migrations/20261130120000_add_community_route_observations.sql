
-- Bring the existing Location table in line with the current map data adapter.
alter table public."Location" add column if not exists "parentLocationId" text;
alter table public."Location" add column if not exists "wifiStatus" text;
do $body$ begin
  if not exists (select 1 from pg_constraint where conname = 'Location_parentLocationId_fkey') then
    alter table public."Location" add constraint "Location_parentLocationId_fkey"
      foreign key ("parentLocationId") references public."Location"(id) on delete set null;
  end if;
end $body$;
create index if not exists "Location_parentLocationId_idx" on public."Location"("parentLocationId");

-- Anonymous, consent-based off-route observations for EKSU Smart Routing.
-- The browser session token is hashed server-side; no account or identity is stored.
create table if not exists public."CommunityRouteObservation" (
  id text primary key,
  "routeKey" text not null,
  "contributorHash" text not null,
  points jsonb not null,
  distance double precision not null check (distance between 20 and 1800),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  "submittedAt" timestamptz not null default now(),
  constraint "CommunityRouteObservation_route_contributor_key" unique ("routeKey", "contributorHash")
);
create index if not exists "CommunityRouteObservation_status_idx"
  on public."CommunityRouteObservation"(status);
create index if not exists "CommunityRouteObservation_routeKey_idx"
  on public."CommunityRouteObservation"("routeKey");
alter table public."CommunityRouteObservation" enable row level security;
revoke all on table public."CommunityRouteObservation" from anon, authenticated;
grant select, insert, update, delete on table public."CommunityRouteObservation" to service_role;
-- Server-side requests use SUPABASE_SECRET_KEY and bypass RLS.
