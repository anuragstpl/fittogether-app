-- Store subscriptions, as checked by the verify-purchase function. One row per subscription
-- (Apple's original transaction id, or Google's purchase token), tied to the account that
-- claimed it first, so one subscription can't make several accounts Pro.
create table public.subscriptions (
  platform text not null check (platform in ('ios', 'android')),
  original_id text not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  product text not null,
  expires_at timestamptz not null,
  environment text not null default 'production',
  updated_at timestamptz not null default now(),
  primary key (platform, original_id)
);
create index subscriptions_user on public.subscriptions (user_id);

alter table public.subscriptions enable row level security;

-- People can see their own subscriptions. There is no policy for writing, so with row-level
-- security on only the verify-purchase function (service role) can add or change rows.
create policy "own subscriptions" on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
