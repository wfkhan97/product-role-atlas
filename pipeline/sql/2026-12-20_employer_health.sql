-- pipeline/sql/2026-12-20_employer_health.sql: one row per employer and role set, saying how the refreshes have read
-- its board (PLAN.md, "A health record per employer, the boards that moved, expiry off", 2026-12-20). Project: GradBuddy
-- (joanndudsiqrfoemwogm), beside backlog_files, postings and runs: the scrape jobs run on separate runners that share
-- nothing but this database, and an employer whose fetch fails writes no file.
-- Written by pipeline/health.py (record) at the end of each pipeline.scrape run with the database on; read by
-- `pipeline.health status`, `pipeline.scrape --failing` and `pipeline.resolve --from-health`. Applied once through the
-- Supabase connector (apply_migration) or by the owner in the SQL editor; never from a browser session. Until it is
-- applied the code does nothing with it and says so in one INFO line.
--
-- Additive only, and safe to run twice. Service role only: row-level security on with no policies, as public.runs.
-- Nothing deletes a row. A row holds names, dates, counts and a short note; no posting text and no secret.
create table if not exists public.employer_health (
  role_set      text not null,                        -- product, mba, tech
  slug          text not null,                        -- the employer's file name (pipeline.scrape.slug)
  company       text not null,
  ats           text,                                 -- the registry's family at the last attempt
  last_attempt  date not null,                        -- the day of the last attempt to read the board
  last_full     date,                                 -- the last complete read: every search read, nothing left unread
  last_read     date,                                 -- the last day postings were read at all, in full or in part
  misses        integer not null default 0,           -- attempts in a row that read nothing; any read sets it to 0
  partial_runs  integer not null default 0,           -- attempts in a row that read only part; a full read sets it to 0
  last_status   text not null check (last_status in ('full', 'partial', 'not_read')),
  last_kind     text not null check (last_kind in ('ok', 'page_cap', 'front_end', 'few_came_back', 'listing_error',
                                                   'moved', 'dns', 'timeout', 'server_error', 'refused',
                                                   'out_of_time', 'other')),
  last_note     text check (last_note is null or char_length(last_note) <= 300),
  updated_at    timestamptz not null default now(),
  primary key (role_set, slug)
);
comment on table public.employer_health is 'how the refreshes read each employer''s board: one row per role set and employer (pipeline/health.py)';
comment on column public.employer_health.misses is 'attempts in a row that read nothing (failed, refused, board down, out of time, moved); any read sets it to 0';
comment on column public.employer_health.partial_runs is 'attempts in a row that read only part; a full read sets it to 0, an attempt that read nothing leaves it';
create index if not exists employer_health_failing_idx on public.employer_health (role_set, misses desc);
alter table public.employer_health enable row level security;
-- no policies on purpose: service role only.
