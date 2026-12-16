-- Prevent direct reads of stock/cost columns; use role-scoped product read models.
revoke select on public.products from authenticated;
grant select (id) on public.products to authenticated;

create or replace view public.product_catalogue with (security_barrier=true) as
select id,name,sku,unit,unit_price,description,is_active from public.products
where is_active=true and private.current_app_role() in ('administrator','inventory_staff','sales_staff','customer');
create or replace view public.product_sales with (security_barrier=true) as
select id,name,sku,unit,unit_price,quantity_on_hand,reorder_level,description,is_active from public.products
where is_active=true and private.current_app_role() in ('administrator','sales_staff');
create or replace view public.product_operations with (security_barrier=true) as
select id,category_id,name,sku,description,unit,unit_price,quantity_on_hand,reorder_level,is_active,created_by,created_at,updated_at
from public.products where private.current_app_role() in ('administrator','inventory_staff');
create or replace view public.inventory_summary with (security_barrier=true) as
select p.id,p.sku,p.name,p.unit,p.quantity_on_hand,p.reorder_level,p.unit_price,
  (p.quantity_on_hand<=p.reorder_level) as is_low_stock,c.name as category_name
from public.products p left join public.categories c on c.id=p.category_id
where p.is_active=true and private.current_app_role() in ('administrator','inventory_staff');
create or replace view public.sales_summary with (security_barrier=true) as
select date_trunc('month',order_date)::date as month,count(*) as order_count,
  coalesce(sum(total) filter(where status<>'cancelled'),0) as gross_sales
from public.sales_orders where private.current_app_role() in ('administrator','sales_staff') group by 1;
