-- The identity link (PLAN.md, "The identity link", 2026-12-05): which email a browser's capture visitor id belongs to,
-- so the owner can count people rather than browsers without putting an email on any event row.
-- Project: gradbuddy-catalog (qqkzbzwmpkrmlicoxijy), the one web/config.js points at. Applied by the owner in the SQL
-- editor (or the Supabase connector on the owner's word); never from a browser session. CONFIG.IDENTITY_LINK_ENABLED
-- stays false until `list_tables` shows identity_link.
--
-- Apply after 2026-12-05_rewrite_log.sql (the view reads rewrite_log). One new table, one new schema and one
-- owner-only view, safe to run twice; events, ask_log and rewrite_log are unchanged (no email
-- column on any of them). The browser writes identity_link with the publishable key (web/capture.js link): one row per
-- visitor and email, when an email is accepted (question 3 of the front door, the door, an intake box, the sign-in)
-- and once on a load that finds an email kept in the browser with no link written yet. A second insert of the same pair
-- is refused by the unique constraint with a 409, which the browser reads as done (as Capture.waitlist does: PostgREST's
-- duplicate-ignoring upsert would need select on the table, which the policy withholds on purpose). Anyone may insert;
-- nobody reads it from the browser.

create table if not exists public.identity_link (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor text not null check (visitor ~ '^[0-9a-f]{24}$'),
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 320 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  constraint identity_link_visitor_email unique (visitor, email)
);
comment on table public.identity_link is 'Which email a capture visitor id belongs to: one row per (visitor, email), written by the browser when an email is accepted. Insert only from the browser. Read by the owner alone (owner_reports.activity_people).';
comment on column public.identity_link.visitor is 'The capture visitor id (localStorage capture.visitor), as on events.visitor, ask_log.visitor and rewrite_log.visitor.';
comment on column public.identity_link.email is 'The email accepted in that browser, trimmed and lower-cased, at most 320 characters.';

create index if not exists identity_link_email_idx on public.identity_link (email);

alter table public.identity_link enable row level security;
revoke all on public.identity_link from anon, authenticated;
grant insert on public.identity_link to anon;
drop policy if exists "anyone may link a visitor" on public.identity_link;
create policy "anyone may link a visitor" on public.identity_link for insert to anon
  with check (email = lower(btrim(email)) and char_length(email) between 3 and 320);

-- The owner's view: every events, ask_log and rewrite_log row with the person it belongs to. It lives in its own
-- schema, owner_reports, which PostgREST does not expose (only the schemas in the API settings are: public and
-- graphql_public) and on which anon and authenticated have no usage; it runs with the reader's rights
-- (security_invoker), so even a grant made by mistake would meet the tables' own row-level security and the missing
-- select grants; and every right on it is revoked from anon and authenticated. The owner reads it in the SQL editor.
-- A visitor linked to several emails is read as its earliest link (by created_at, then id); `emails` counts its links.
-- `person` is the email where the visitor is linked, else the visitor id, else (an event of before 2026-11-05, with no
-- visitor) 'session:' and the session id. `test` is true for an email starting with `cowork.` and for wk332@cornell.edu.
create schema if not exists owner_reports;
revoke all on schema owner_reports from public, anon, authenticated;

create or replace view owner_reports.activity_people with (security_invoker = true) as
with link as (
  select distinct on (visitor) visitor, email, count(*) over (partition by visitor) as emails
  from public.identity_link
  order by visitor, created_at, id
),
rows as (
  select 'event'::text as source, e.id, e.created_at, e.visitor, e.session, e.name as what, e.screen, e.cta, e.role_id, null::text as text
  from public.events e
  union all
  select 'ask', a.id, a.created_at, a.visitor, null, a.event, a.screen, null, null, a.text
  from public.ask_log a
  union all
  select 'rewrite', r.id, r.created_at, r.visitor, null, 'rewrite', null, null, r.role_id, r.text
  from public.rewrite_log r
)
select r.source, r.id, r.created_at, r.visitor, r.session, r.what, r.screen, r.cta, r.role_id, r.text,
       l.email, coalesce(l.emails, 0) as emails,
       coalesce(l.email, r.visitor, 'session:' || r.session) as person,
       coalesce(l.email like 'cowork.%' or l.email = 'wk332@cornell.edu', false) as test
from rows r
left join link l on l.visitor = r.visitor;
comment on view owner_reports.activity_people is 'Owner only: every events, ask_log and rewrite_log row with person = the linked email (the visitor''s earliest identity_link), else the visitor id, else session:<id>; test = cowork.* or wk332@cornell.edu.';
revoke all on owner_reports.activity_people from public, anon, authenticated;
