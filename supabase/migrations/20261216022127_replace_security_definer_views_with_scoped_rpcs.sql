-- Replace role-filtered SECURITY DEFINER views with invoker RPC wrappers.
drop view if exists public.product_sales;
drop view if exists public.product_operations;
drop view if exists public.inventory_summary;
drop view if exists public.sales_summary;

revoke select on public.products from authenticated;
grant select (id,name,sku,unit,unit_price,description,is_active) on public.products to authenticated;

create or replace view public.product_catalogue with (security_invoker=true,security_barrier=true) as
select id,name,sku,unit,unit_price,description,is_active from public.products
where is_active=true and private.current_app_role() in ('administrator','inventory_staff','sales_staff','customer');

create or replace function private.read_product_sales()
returns table(id uuid,name text,sku text,unit text,unit_price numeric,quantity_on_hand integer,reorder_level integer,description text,is_active boolean)
language sql stable security definer set search_path=pg_catalog,public,private
as $$
  select p.id,p.name,p.sku,p.unit,p.unit_price,p.quantity_on_hand,p.reorder_level,p.description,p.is_active
  from public.products p where p.is_active=true and private.current_app_role() in ('administrator','sales_staff')
$$;
revoke all on function private.read_product_sales() from public,anon;
grant execute on function private.read_product_sales() to authenticated;
create function public.product_sales()
returns table(id uuid,name text,sku text,unit text,unit_price numeric,quantity_on_hand integer,reorder_level integer,description text,is_active boolean)
language sql stable security invoker set search_path=public,private
as $$ select * from private.read_product_sales() $$;
revoke all on function public.product_sales() from public,anon;
grant execute on function public.product_sales() to authenticated;

create or replace function private.read_product_operations()
returns table(id uuid,category_id uuid,name text,sku text,description text,unit text,unit_price numeric,quantity_on_hand integer,reorder_level integer,is_active boolean,created_by uuid,created_at timestamptz,updated_at timestamptz)
language sql stable security definer set search_path=pg_catalog,public,private
as $$
  select p.id,p.category_id,p.name,p.sku,p.description,p.unit,p.unit_price,p.quantity_on_hand,p.reorder_level,p.is_active,p.created_by,p.created_at,p.updated_at
  from public.products p where private.current_app_role() in ('administrator','inventory_staff')
$$;
revoke all on function private.read_product_operations() from public,anon;
grant execute on function private.read_product_operations() to authenticated;
create function public.product_operations()
returns table(id uuid,category_id uuid,name text,sku text,description text,unit text,unit_price numeric,quantity_on_hand integer,reorder_level integer,is_active boolean,created_by uuid,created_at timestamptz,updated_at timestamptz)
language sql stable security invoker set search_path=public,private
as $$ select * from private.read_product_operations() $$;
revoke all on function public.product_operations() from public,anon;
grant execute on function public.product_operations() to authenticated;

create or replace function private.read_inventory_summary()
returns table(id uuid,sku text,name text,unit text,quantity_on_hand integer,reorder_level integer,unit_price numeric,is_low_stock boolean,category_name text)
language sql stable security definer set search_path=pg_catalog,public,private
as $$
  select p.id,p.sku,p.name,p.unit,p.quantity_on_hand,p.reorder_level,p.unit_price,
    (p.quantity_on_hand<=p.reorder_level),c.name
  from public.products p left join public.categories c on c.id=p.category_id
  where p.is_active=true and private.current_app_role() in ('administrator','inventory_staff')
$$;
revoke all on function private.read_inventory_summary() from public,anon;
grant execute on function private.read_inventory_summary() to authenticated;
create function public.inventory_summary()
returns table(id uuid,sku text,name text,unit text,quantity_on_hand integer,reorder_level integer,unit_price numeric,is_low_stock boolean,category_name text)
language sql stable security invoker set search_path=public,private
as $$ select * from private.read_inventory_summary() $$;
revoke all on function public.inventory_summary() from public,anon;
grant execute on function public.inventory_summary() to authenticated;

create or replace function private.read_sales_summary()
returns table(month date,order_count bigint,gross_sales numeric)
language sql stable security definer set search_path=pg_catalog,public,private
as $$
  select date_trunc('month',s.order_date)::date,count(*),
    coalesce(sum(s.total) filter(where s.status<>'cancelled'),0)
  from public.sales_orders s where private.current_app_role() in ('administrator','sales_staff')
  group by 1
$$;
revoke all on function private.read_sales_summary() from public,anon;
grant execute on function private.read_sales_summary() to authenticated;
create function public.sales_summary()
returns table(month date,order_count bigint,gross_sales numeric)
language sql stable security invoker set search_path=public,private
as $$ select * from private.read_sales_summary() $$;
revoke all on function public.sales_summary() from public,anon;
grant execute on function public.sales_summary() to authenticated;
