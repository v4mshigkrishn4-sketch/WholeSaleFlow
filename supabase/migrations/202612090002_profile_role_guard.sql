-- Prevent users from changing their own role through the profile update policy.
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and not public.has_any_role(array['administrator']::public.app_role[]) then
    raise exception 'Only an administrator can change a user's role';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_role_guard on public.profiles;
create trigger profiles_role_guard
before update of role on public.profiles
for each row execute function public.prevent_profile_role_escalation();
