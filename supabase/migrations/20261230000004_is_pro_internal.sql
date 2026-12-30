-- is_pro is only used inside create_crew and crew_capacity; nobody needs to ask it about others.
revoke execute on function public.is_pro(uuid) from authenticated;
