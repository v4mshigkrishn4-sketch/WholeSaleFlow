-- Restrict the legacy SECURITY DEFINER cost reader to inventory staff and administrators.
create or replace function private.read_product_cost_details()
returns table(product_id uuid,cost_price numeric)
language sql stable security definer
set search_path=pg_catalog,public,private
as $$
  select p.id,p.cost_price from public.products p
  where auth.uid() is not null
    and private.current_app_role() in ('administrator','inventory_staff')
$$;
revoke all on function private.read_product_cost_details() from public,anon;
grant execute on function private.read_product_cost_details() to authenticated;
