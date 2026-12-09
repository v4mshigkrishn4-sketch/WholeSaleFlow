-- Add customer portal role and customer-account mapping.
alter type public.app_role add value if not exists 'customer';
alter table public.profiles add column if not exists customer_id uuid references public.customers(id) on delete set null;
alter table public.profiles add column if not exists email text;

update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id and p.email is distinct from u.email;

create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id,full_name,role,email)
  values(new.id,coalesce(new.raw_user_meta_data->>'full_name',split_part(new.email,'@',1)),'sales_staff',new.email)
  on conflict (id) do update set email=excluded.email;
  return new;
end $$;
