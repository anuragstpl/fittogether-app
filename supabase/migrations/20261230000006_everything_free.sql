-- Until FitTogether Pro goes on sale (Play merchant account and App Store subscriptions),
-- everyone gets Pro limits: 20 people per crew and more than one crew. To start selling
-- Pro, restore the check on profiles.pro_until (20261230000002_policies.sql) and set
-- PRO_ON_SALE in src/config.ts.
create or replace function public.is_pro(who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select true;
$$;
