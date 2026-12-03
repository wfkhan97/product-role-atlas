-- The level_set event (PLAN.md, "Roles you're aiming for, one role search, the level carried", 2026-12-02).
-- Project: gradbuddy-catalog (qqkzbzwmpkrmlicoxijy), the one web/config.js points at. Applied after
-- 2026-11-05_journey.sql, by the owner in the SQL editor (or the Supabase connector on the owner's word); never from a
-- thread or a browser session. CONFIG.LEVEL_EVENT_ENABLED stays false until `list_tables` shows events.level.
--
-- Additive only, and safe to run twice: one new nullable column with its own check, and its comment. Nothing of an
-- earlier file changes, and every row of before reads null.
--
-- The name: events_name_check has been a shape since 2026-11-05_journey.sql (^[a-z][a-z0-9_]{1,39}$), and level_set
-- fits it, so the name check needs no widening; the closed list of names is web/capture.js (EVENTS, LEVEL_EVENTS).
-- What the event needs is a place for the level: a level chip on Recommended for you (#/skills) sends level_set with
-- the level picked, one of Find jobs' four level words. PostgREST refuses a whole row that names a column the table
-- lacks, so the browser sends nothing until the flag is on.

alter table public.events add column if not exists level text
  check (level is null or level in ('associate', 'mid', 'staff', 'director'));
comment on column public.events.level is 'The level a person picked on Recommended for you (Find jobs'' four words: associate, mid, staff, director); set on level_set events only, null otherwise.';
