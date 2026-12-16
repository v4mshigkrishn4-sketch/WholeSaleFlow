-- Strict role isolation: only administrators may cross department boundaries.
do $$
declare p record;
begin
  for p in
    select schemaname,tablename,policyname from pg_policies
    where schemaname='public' and tablename=any(array[
      'profiles','categories','products','customers','suppliers','stock_movements',
      'purchase_orders','purchase_order_items','sales_orders','sales_order_items',
      'invoices','payments','audit_logs','quick_action_usage'
    ])
  loop execute format('drop policy if exists %I on %I.%I',p.policyname,p.schemaname,p.tablename); end loop;
end $$;

create policy profiles_read_self_or_admin on public.profiles for select to authenticated
using (id=auth.uid() or private.current_app_role()='administrator');
create policy profiles_admin_manage on public.profiles for all to authenticated
using (private.current_app_role()='administrator') with check (private.current_app_role()='administrator');

create policy categories_read_ops on public.categories for select to authenticated
using (private.current_app_role() in ('administrator','inventory_staff'));
create policy categories_admin_manage on public.categories for all to authenticated
using (private.current_app_role() in ('administrator','inventory_staff'))
with check (private.current_app_role() in ('administrator','inventory_staff'));

create policy products_read_role on public.products for select to authenticated
using (private.current_app_role() in ('administrator','inventory_staff','sales_staff')
  or (private.current_app_role()='customer' and is_active=true));
create policy products_write_ops on public.products for all to authenticated
using (private.current_app_role() in ('administrator','inventory_staff'))
with check (private.current_app_role() in ('administrator','inventory_staff'));

create policy customers_read_scoped on public.customers for select to authenticated
using (private.current_app_role() in ('administrator','sales_staff')
  or (private.current_app_role()='customer' and id=private.current_customer_id()));
create policy customers_write_sales on public.customers for all to authenticated
using (private.current_app_role() in ('administrator','sales_staff'))
with check (private.current_app_role() in ('administrator','sales_staff'));

create policy suppliers_read_ops on public.suppliers for select to authenticated
using (private.current_app_role() in ('administrator','inventory_staff'));
create policy suppliers_write_ops on public.suppliers for all to authenticated
using (private.current_app_role() in ('administrator','inventory_staff'))
with check (private.current_app_role() in ('administrator','inventory_staff'));

create policy stock_read_ops on public.stock_movements for select to authenticated
using (private.current_app_role() in ('administrator','inventory_staff'));
create policy stock_write_ops on public.stock_movements for all to authenticated
using (private.current_app_role() in ('administrator','inventory_staff'))
with check (private.current_app_role() in ('administrator','inventory_staff'));
create policy stock_sales_deduct on public.stock_movements for insert to authenticated
with check (private.current_app_role()='sales_staff' and movement_type='sale' and quantity_delta<0
  and reference_type='sales_order'
  and exists(select 1 from public.sales_orders so where so.id=reference_id and so.created_by=auth.uid()));

create policy purchases_read_ops on public.purchase_orders for select to authenticated
using (private.current_app_role() in ('administrator','inventory_staff'));
create policy purchases_write_ops on public.purchase_orders for all to authenticated
using (private.current_app_role() in ('administrator','inventory_staff'))
with check (private.current_app_role() in ('administrator','inventory_staff'));
create policy purchase_items_read_ops on public.purchase_order_items for select to authenticated
using (private.current_app_role() in ('administrator','inventory_staff'));
create policy purchase_items_write_ops on public.purchase_order_items for all to authenticated
using (private.current_app_role() in ('administrator','inventory_staff'))
with check (private.current_app_role() in ('administrator','inventory_staff'));

create policy sales_orders_read_scoped on public.sales_orders for select to authenticated
using (private.current_app_role() in ('administrator','sales_staff')
  or (private.current_app_role()='customer' and customer_id=private.current_customer_id()));
create policy sales_orders_write_staff on public.sales_orders for all to authenticated
using (private.current_app_role() in ('administrator','sales_staff'))
with check (private.current_app_role() in ('administrator','sales_staff'));
create policy sales_items_read_scoped on public.sales_order_items for select to authenticated
using (private.current_app_role() in ('administrator','sales_staff')
  or (private.current_app_role()='customer' and exists(select 1 from public.sales_orders so
    where so.id=sales_order_id and so.customer_id=private.current_customer_id())));
create policy sales_items_write_staff on public.sales_order_items for all to authenticated
using (private.current_app_role() in ('administrator','sales_staff'))
with check (private.current_app_role() in ('administrator','sales_staff'));

create policy invoices_read_scoped on public.invoices for select to authenticated
using (private.current_app_role() in ('administrator','sales_staff')
  or (private.current_app_role()='customer' and exists(select 1 from public.sales_orders so
    where so.id=sales_order_id and so.customer_id=private.current_customer_id())));
create policy invoices_write_staff on public.invoices for all to authenticated
using (private.current_app_role() in ('administrator','sales_staff'))
with check (private.current_app_role() in ('administrator','sales_staff'));
create policy payments_read_scoped on public.payments for select to authenticated
using (private.current_app_role() in ('administrator','sales_staff')
  or (private.current_app_role()='customer' and exists(select 1 from public.invoices i
    join public.sales_orders so on so.id=i.sales_order_id
    where i.id=invoice_id and so.customer_id=private.current_customer_id())));
create policy payments_write_staff on public.payments for all to authenticated
using (private.current_app_role() in ('administrator','sales_staff'))
with check (private.current_app_role() in ('administrator','sales_staff'));

create policy audit_admin_read on public.audit_logs for select to authenticated
using (private.current_app_role()='administrator');
create policy audit_admin_insert on public.audit_logs for insert to authenticated
with check (private.current_app_role()='administrator');
create policy quick_action_usage_read_scoped on public.quick_action_usage for select to authenticated
using (user_id=auth.uid() or private.current_app_role()='administrator');
create policy quick_action_usage_insert_own on public.quick_action_usage for insert to authenticated
with check (user_id=auth.uid());

create or replace view public.product_catalogue with (security_invoker=true,security_barrier=true) as
select id,name,sku,unit,unit_price,description,is_active from public.products
where is_active=true and private.current_app_role() in ('administrator','inventory_staff','sales_staff','customer');
create or replace view public.product_sales with (security_invoker=true,security_barrier=true) as
select id,name,sku,unit,unit_price,quantity_on_hand,reorder_level,description,is_active from public.products
where is_active=true and private.current_app_role() in ('administrator','sales_staff');
create or replace view public.product_operations with (security_invoker=true,security_barrier=true) as
select id,category_id,name,sku,description,unit,unit_price,quantity_on_hand,reorder_level,is_active,created_by,created_at,updated_at
from public.products where private.current_app_role() in ('administrator','inventory_staff');
create or replace view public.inventory_summary with (security_invoker=true,security_barrier=true) as
select p.id,p.sku,p.name,p.unit,p.quantity_on_hand,p.reorder_level,p.unit_price,
  (p.quantity_on_hand<=p.reorder_level) as is_low_stock,c.name as category_name
from public.products p left join public.categories c on c.id=p.category_id
where p.is_active=true and private.current_app_role() in ('administrator','inventory_staff');
create or replace view public.sales_summary with (security_invoker=true,security_barrier=true) as
select date_trunc('month',order_date)::date as month,count(*) as order_count,
  coalesce(sum(total) filter(where status<>'cancelled'),0) as gross_sales
from public.sales_orders where private.current_app_role() in ('administrator','sales_staff') group by 1;
create or replace view private.product_cost_details as
select id,cost_price from public.products
where private.current_app_role() in ('administrator','inventory_staff');

create or replace function public.manager_dashboard_summary()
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
revoke all on function public.manager_dashboard_summary() from public,anon;
grant execute on function public.manager_dashboard_summary() to authenticated;

create or replace function private.cancel_wholesale_order(p_order_id uuid,p_kind text)
returns void language plpgsql security definer
set search_path=pg_catalog,public,private as $$
declare v_role text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  v_role:=private.current_app_role()::text;
  if p_kind not in ('sale','purchase') then raise exception 'Invalid order type'; end if;
  if p_kind='sale' and v_role not in ('administrator','sales_staff') then
    raise exception 'Only sales staff or an administrator may cancel sales orders';
  end if;
  if p_kind='purchase' and v_role not in ('administrator','inventory_staff') then
    raise exception 'Only inventory staff or an administrator may cancel purchase orders';
  end if;
  if p_kind='sale' then
    perform 1 from public.sales_orders where id=p_order_id and status<>'cancelled' for update;
    if not found then raise exception 'Sales order not found or already cancelled'; end if;
    insert into public.stock_movements(product_id,movement_type,quantity_delta,reference_type,reference_id,notes,created_by)
    select product_id,'return',quantity,'sales_order',p_order_id,'Cancellation reversal',auth.uid()
    from public.sales_order_items where sales_order_id=p_order_id;
    update public.sales_orders set status='cancelled' where id=p_order_id;
  else
    perform 1 from public.purchase_orders where id=p_order_id and status<>'cancelled' for update;
    if not found then raise exception 'Purchase order not found or already cancelled'; end if;
    insert into public.stock_movements(product_id,movement_type,quantity_delta,reference_type,reference_id,notes,created_by)
    select product_id,'adjustment',-quantity,'purchase_order',p_order_id,'Cancellation reversal',auth.uid()
    from public.purchase_order_items where purchase_order_id=p_order_id;
    update public.purchase_orders set status='cancelled' where id=p_order_id;
  end if;
end $$;
revoke all on function private.cancel_wholesale_order(uuid,text) from public,anon;
grant execute on function private.cancel_wholesale_order(uuid,text) to authenticated;
