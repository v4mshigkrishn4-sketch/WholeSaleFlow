-- Role-specific row security and read models.
create schema if not exists private;
revoke all on schema private from public,anon;
grant usage on schema private to authenticated;
do $$
begin
  if to_regprocedure('public.current_app_role()') is not null then
    execute 'alter function public.current_app_role() set schema private';
  end if;
  if to_regprocedure('public.has_any_role(public.app_role[])') is not null then
    execute 'alter function public.has_any_role(public.app_role[]) set schema private';
  end if;
end $$;
create or replace function private.current_customer_id()
returns uuid language sql stable security definer set search_path = public
as $$ select customer_id from public.profiles where id = auth.uid() and is_active = true $$;
revoke all on function private.current_customer_id() from public,anon;
revoke all on function private.current_app_role() from public,anon;
revoke all on function private.has_any_role(public.app_role[]) from public,anon;
grant execute on function private.current_customer_id() to authenticated;
grant execute on function private.current_app_role() to authenticated;
grant execute on function private.has_any_role(public.app_role[]) to authenticated;

create or replace function public.prevent_profile_role_escalation()
returns trigger language plpgsql security definer set search_path = public, private
as $$
begin
  if new.role is distinct from old.role
     and private.current_app_role() <> 'administrator' then
    raise exception 'Only an administrator can change a user role';
  end if;
  return new;
end $$;
drop trigger if exists profiles_role_guard on public.profiles;
create trigger profiles_role_guard before update of role on public.profiles
for each row execute function public.prevent_profile_role_escalation();
do $$ declare p record; begin
  for p in select schemaname,tablename,policyname from pg_policies where schemaname='public'
    and tablename = any(array['profiles','categories','suppliers','customers','products','stock_movements','purchase_orders','purchase_order_items','sales_orders','sales_order_items','invoices','payments','audit_logs','quick_action_usage'])
  loop execute format('drop policy if exists %I on %I.%I',p.policyname,p.schemaname,p.tablename); end loop;
end $$;

create policy profiles_read_scoped on public.profiles for select to authenticated
using (id = auth.uid() or private.current_app_role() in ('administrator','manager'));
create policy profiles_admin_manage on public.profiles for all to authenticated
using (private.current_app_role() = 'administrator') with check (private.current_app_role() = 'administrator');

create policy products_read_role on public.products for select to authenticated
using (private.current_app_role() in ('administrator','manager','inventory_staff','sales_staff') or (private.current_app_role() = 'customer' and is_active = true));
create policy products_write_ops on public.products for all to authenticated
using (private.current_app_role() in ('administrator','manager','inventory_staff')) with check (private.current_app_role() in ('administrator','manager','inventory_staff'));

create policy categories_read_signed_in on public.categories for select to authenticated using (true);
create policy categories_admin_manage on public.categories for all to authenticated
using (private.current_app_role() in ('administrator','manager')) with check (private.current_app_role() in ('administrator','manager'));

create policy customers_read_scoped on public.customers for select to authenticated
using (private.current_app_role() in ('administrator','manager','sales_staff') or (private.current_app_role() = 'customer' and id = private.current_customer_id()));
create policy customers_write_sales on public.customers for all to authenticated
using (private.current_app_role() in ('administrator','manager','sales_staff')) with check (private.current_app_role() in ('administrator','manager','sales_staff'));

create policy suppliers_read_ops on public.suppliers for select to authenticated
using (private.current_app_role() in ('administrator','manager','inventory_staff'));
create policy suppliers_write_ops on public.suppliers for all to authenticated
using (private.current_app_role() in ('administrator','manager','inventory_staff')) with check (private.current_app_role() in ('administrator','manager','inventory_staff'));

create policy stock_read_ops on public.stock_movements for select to authenticated
using (private.current_app_role() in ('administrator','manager','inventory_staff'));
create policy stock_write_ops on public.stock_movements for all to authenticated
using (private.current_app_role() in ('administrator','manager','inventory_staff')) with check (private.current_app_role() in ('administrator','manager','inventory_staff'));
create policy stock_sales_deduct on public.stock_movements for insert to authenticated
with check (private.current_app_role()='sales_staff' and movement_type='sale' and quantity_delta<0
  and reference_type='sales_order'
  and exists (select 1 from public.sales_orders so where so.id=reference_id and so.created_by=auth.uid()));

create policy purchases_read_ops on public.purchase_orders for select to authenticated
using (private.current_app_role() in ('administrator','manager','inventory_staff'));
create policy purchases_write_ops on public.purchase_orders for all to authenticated
using (private.current_app_role() in ('administrator','manager','inventory_staff')) with check (private.current_app_role() in ('administrator','manager','inventory_staff'));
create policy purchase_items_read_ops on public.purchase_order_items for select to authenticated
using (private.current_app_role() in ('administrator','manager','inventory_staff'));
create policy purchase_items_write_ops on public.purchase_order_items for all to authenticated
using (private.current_app_role() in ('administrator','manager','inventory_staff')) with check (private.current_app_role() in ('administrator','manager','inventory_staff'));

create policy sales_orders_read_scoped on public.sales_orders for select to authenticated
using (private.current_app_role() in ('administrator','manager','sales_staff') or (private.current_app_role() = 'customer' and customer_id = private.current_customer_id()));
create policy sales_orders_write_staff on public.sales_orders for all to authenticated
using (private.current_app_role() in ('administrator','manager','sales_staff')) with check (private.current_app_role() in ('administrator','manager','sales_staff'));

create policy sales_items_read_scoped on public.sales_order_items for select to authenticated
using (private.current_app_role() in ('administrator','manager','sales_staff') or (private.current_app_role() = 'customer' and exists (select 1 from public.sales_orders so where so.id=sales_order_id and so.customer_id=private.current_customer_id())));
create policy sales_items_write_staff on public.sales_order_items for all to authenticated
using (private.current_app_role() in ('administrator','manager','sales_staff')) with check (private.current_app_role() in ('administrator','manager','sales_staff'));

create policy invoices_read_scoped on public.invoices for select to authenticated
using (private.current_app_role() in ('administrator','manager','sales_staff') or (private.current_app_role() = 'customer' and exists (select 1 from public.sales_orders so where so.id=sales_order_id and so.customer_id=private.current_customer_id())));
create policy invoices_write_staff on public.invoices for all to authenticated
using (private.current_app_role() in ('administrator','manager','sales_staff')) with check (private.current_app_role() in ('administrator','manager','sales_staff'));

create policy payments_read_scoped on public.payments for select to authenticated
using (private.current_app_role() in ('administrator','manager','sales_staff') or (private.current_app_role() = 'customer' and exists (
  select 1 from public.invoices i join public.sales_orders so on so.id=i.sales_order_id
  where i.id=invoice_id and so.customer_id=private.current_customer_id())));
create policy payments_write_staff on public.payments for all to authenticated
using (private.current_app_role() in ('administrator','manager','sales_staff')) with check (private.current_app_role() in ('administrator','manager','sales_staff'));

create policy audit_admin_read on public.audit_logs for select to authenticated using (private.current_app_role()='administrator');
create policy audit_admin_manager_insert on public.audit_logs for insert to authenticated with check (private.current_app_role() in ('administrator','manager'));

create policy quick_action_usage_read_scoped on public.quick_action_usage for select to authenticated
using (user_id=auth.uid() or private.current_app_role() in ('administrator','manager'));
create policy quick_action_usage_insert_own on public.quick_action_usage for insert to authenticated with check (user_id=auth.uid());

revoke update on public.profiles from authenticated;
grant update (full_name,phone,email,role,customer_id,is_active) on public.profiles to authenticated;
grant select,insert,update,delete on public.categories,public.suppliers,public.customers,public.stock_movements,public.purchase_orders,public.purchase_order_items,public.sales_orders,public.sales_order_items,public.invoices,public.payments to authenticated;
grant select,insert on public.quick_action_usage to authenticated;

-- Views use invoker permissions and expose only role-appropriate fields.
drop view if exists public.product_catalogue;
drop view if exists public.product_sales;
drop view if exists public.product_operations;
drop view if exists public.inventory_summary;
drop view if exists public.sales_summary;

create view public.product_catalogue with (security_invoker=true,security_barrier=true) as
select id,name,sku,unit,unit_price,description,is_active from public.products
where is_active=true and private.current_app_role() in ('administrator','manager','inventory_staff','sales_staff','customer');
create view public.product_sales with (security_invoker=true,security_barrier=true) as
select id,name,sku,unit,unit_price,quantity_on_hand,reorder_level,description,is_active from public.products
where is_active=true and private.current_app_role() in ('administrator','manager','sales_staff');
create view public.product_operations with (security_invoker=true,security_barrier=true) as
select id,category_id,name,sku,description,unit,unit_price,quantity_on_hand,reorder_level,is_active,created_by,created_at,updated_at
from public.products where private.current_app_role() in ('administrator','manager','inventory_staff');

revoke select on public.products from authenticated;
grant select (id,category_id,name,sku,description,unit,unit_price,quantity_on_hand,reorder_level,is_active,created_by,created_at,updated_at) on public.products to authenticated;
grant insert,update,delete on public.products to authenticated;
grant select on public.product_catalogue,public.product_sales,public.product_operations to authenticated;

create view public.inventory_summary with (security_invoker=true,security_barrier=true) as
select p.id,p.sku,p.name,p.unit,p.quantity_on_hand,p.reorder_level,p.unit_price,
       (p.quantity_on_hand<=p.reorder_level) as is_low_stock,c.name as category_name
from public.products p left join public.categories c on c.id=p.category_id
where p.is_active=true and private.current_app_role() in ('administrator','manager','inventory_staff');
create view public.sales_summary with (security_invoker=true,security_barrier=true) as
select date_trunc('month',order_date)::date as month,count(*) as order_count,
       coalesce(sum(total) filter (where status<>'cancelled'),0) as gross_sales
from public.sales_orders where private.current_app_role() in ('administrator','manager','sales_staff') group by 1;
revoke all on public.inventory_summary,public.sales_summary from anon,authenticated;
grant select on public.inventory_summary,public.sales_summary to authenticated;

-- Cost figures are exposed only through an authenticated role-checking RPC.
create or replace view private.product_cost_details as
select id,cost_price from public.products
where private.current_app_role() in ('administrator','manager','inventory_staff');
grant select on private.product_cost_details to authenticated;
create or replace function public.product_cost_details()
returns table(product_id uuid,cost_price numeric)
language sql stable security invoker set search_path = public,private
as $$ select id,cost_price from private.product_cost_details $$;
revoke all on function public.product_cost_details() from public,anon;
grant execute on function public.product_cost_details() to authenticated;
