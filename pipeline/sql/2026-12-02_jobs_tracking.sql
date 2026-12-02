-- Find jobs remembers what you saw, visited and applied to (PLAN.md, "Find jobs remembers what you saw, visited and
-- applied to", 2026-12-02). Project: gradbuddy-catalog (qqkzbzwmpkrmlicoxijy), the one web/config.js points at. Applied
-- after 2026-12-02_accounts.sql, by the owner (or the Supabase connector on the owner's word); never from a browser
-- session. CONFIG.JOBS_TRACK_ENABLED stays false until `list_tables` shows both tables below, and it does nothing
-- while CONFIG.ACCOUNTS_ENABLED is off (no session, no mark).
--
-- Additive only, and safe to run twice: new tables with `if not exists`, policies dropped and made again on the new
-- tables alone, comments rewritten. Nothing of an earlier file changes.
--
-- Two tables, every row a signed-in person's own (auth.uid()), read and written from the browser with the person's
-- token (web/state.js loadMarks, saveMarks, loadVisit, saveVisit) under row-level security; nothing for anon; the
-- service role for the owner's scripts.
--   job_marks   one row per person per posting they marked. job_key is the posting's key (web/jobs.js jobKey: 16 hex
--               digits of its ATS id or its normalised URL, the same across refreshes; never a row number, which a
--               refresh renumbers). seen_at: the posting's panel was opened; visited_at: "Open role" was clicked;
--               applied_at: the person said they applied (Undo sets it back to null). The mark shown is the highest set.
--               Each write names only its own column, so a late Seen never takes back a Visited or an Applied. A row
--               with every time null is no mark (an Undo whose Apply never reached the table).
--   job_visits  one row per person: the time of their last visit to Find jobs. The screen reads it, then writes the
--               time it opened; postings first seen on or after the day read are New.
-- Forgetting (the button on About you) deletes the person's rows here as in the tables of 2026-11-05_state.sql and
-- 2026-12-02_accounts.sql (web/state.js TABLES, these two only with the flag on); auth.users stays until the owner
-- deletes it, and every row here goes with it (on delete cascade). No URL, title or employer is stored: the key alone.

create table if not exists public.job_marks (
  user_id uuid not null references auth.users (id) on delete cascade,
  job_key text not null check (job_key ~ '^[0-9a-f]{16}$'),
  seen_at timestamptz,
  visited_at timestamptz,
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, job_key)
);

create table if not exists public.job_visits (
  user_id uuid primary key references auth.users (id) on delete cascade,
  last_visit timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.job_marks enable row level security;
alter table public.job_visits enable row level security;

-- own rows only, for every verb; nothing for anon
drop policy if exists "job_marks: own" on public.job_marks;
create policy "job_marks: own" on public.job_marks for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "job_visits: own" on public.job_visits;
create policy "job_visits: own" on public.job_visits for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.job_marks, public.job_visits from anon;
grant select, insert, update, delete on public.job_marks, public.job_visits to authenticated;

comment on table public.job_marks is 'One row per signed-in person per posting marked on Find jobs: when its panel was opened (seen_at), its listing visited (visited_at), applied to (applied_at). Keyed by web/jobs.js jobKey, never a row number. Deleted by Forget.';
comment on column public.job_marks.job_key is '16 hex digits: the posting''s ATS id or normalised URL, hashed (web/jobs.js jobKey). The same across refreshes; no URL is stored.';
comment on column public.job_marks.applied_at is 'Set when the person says they applied; Undo sets it back to null, the visit kept.';
comment on table public.job_visits is 'One row per signed-in person: the last time Find jobs opened, which decides the New badges of the next visit. Deleted by Forget.';
