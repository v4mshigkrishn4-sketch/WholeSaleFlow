-- Put privileged aggregate computation in the private schema; expose an invoker wrapper.
create or replace function private.manager_dashboard_summary()
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public,private as $$
declare result jsonb;
begin
  if private.current_app_role() not in ('administrator','manager') then
    raise exception 'Not permitted to view management aggregates';
  end if;
  select jsonb_build_object(
    'product_count',(select count(*) from public.products where is_active=true),
    'customer_count',(select count(*) from public.customers),
    'supplier_count',(select count(*) from public.suppliers),
    'sales_order_count',(select count(*) from public.sales_orders),
    'purchase_order_count',(select count(*) from public.purchase_orders),
    'low_stock_count',(select count(*) from public.products where is_active=true and quantity_on_hand<=reorder_level),
    'inventory_units',(select coalesce(sum(quantity_on_hand),0) from public.products where is_active=true),
    'sales_total',(select coalesce(sum(total),0) from public.sales_orders where status<>'cancelled'),
    'purchase_total',(select coalesce(sum(total),0) from public.purchase_orders where status<>'cancelled'),
    'stock_value',(select coalesce(sum(quantity_on_hand*cost_price),0) from public.products where is_active=true)
  ) into result;
  return result;
end $$;
revoke all on function private.manager_dashboard_summary() from public,anon;
grant execute on function private.manager_dashboard_summary() to authenticated;
create or replace function public.manager_dashboard_summary()
returns jsonb language sql stable security invoker set search_path=public,private
as $$ select private.manager_dashboard_summary() $$;
revoke all on function public.manager_dashboard_summary() from public,anon;
grant execute on function public.manager_dashboard_summary() to authenticated;
