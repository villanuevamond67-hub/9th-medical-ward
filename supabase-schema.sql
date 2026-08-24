-- RIS 6.0 Online Database Schema
create table if not exists shift_records (
 id uuid primary key default gen_random_uuid(),
 user_id uuid references auth.users(id) on delete cascade not null,
 area text not null,
 shift text not null check (shift in ('AM','PM','Night')),
 record_date date not null,
 payload jsonb not null default '{}'::jsonb,
 created_at timestamptz default now(),
 updated_at timestamptz default now()
);

create index if not exists idx_shift_records_date_area on shift_records(record_date, area);

alter table shift_records enable row level security;

create policy "signed in users can read records"
on shift_records for select
using (auth.uid() = user_id);

create policy "signed in users can insert records"
on shift_records for insert
with check (auth.uid() = user_id);

create policy "signed in users can update own records"
on shift_records for update
using (auth.uid() = user_id);

create policy "signed in users can delete own records"
on shift_records for delete
using (auth.uid() = user_id);
