-- Sleep tracker (Self Care): one row per day, with the time slept in minutes (for example 450 for 7 h 30 min).
create table public.sleep_entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  minutes integer not null check (minutes between 0 and 1440),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.sleep_entries enable row level security;
revoke all on public.sleep_entries from anon;
create policy sleep_entries_owner on public.sleep_entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
