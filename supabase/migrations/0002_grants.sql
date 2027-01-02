-- SermonForge: let signed-in people reach their own rows.
-- New Supabase projects don't grant table access to app users by default.
-- Row Level Security (0001) still limits each person to their own rows.
-- Run once in the Supabase dashboard: SQL Editor > New query > paste > Run.

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.sermons to authenticated;
grant select, insert, update, delete on public.highlights to authenticated;
grant select on public.sermon_usage to authenticated;
