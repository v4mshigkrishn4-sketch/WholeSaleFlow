-- WholeSaleFlow core schema. Review role policies against your organisation's policy before production.
create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('administrator','manager','inventory_staff','sales_staff');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.wf_order_status as enum ('draft','submitted','confirmed','processing','partially_fulfilled','fulfilled','cancelled');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.wf_payment_status as enum ('pending','partial','paid','refunded','failed');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role public.app_role not null default 'sales_staff',
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now()
);
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  address text,
  tax_number text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  billing_address text,
  shipping_address text,
  tax_number text,
  credit_limit numeric(14,2) not null default 0 check (credit_limit >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  sku text not null unique,
  description text,
  unit text not null default 'unit',
  unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  cost_price numeric(14,2) not null default 0 check (cost_price >= 0),
  quantity_on_hand integer not null default 0 check (quantity_on_hand >= 0),
  reorder_level integer not null default 0 check (reorder_level >= 0),
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  movement_type text not null check (movement_type in ('opening','purchase','sale','adjustment','return')),
  quantity_delta integer not null check (quantity_delta <> 0),
  reference_type text,
  reference_id uuid,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  order_number text not null unique,
  status public.wf_order_status not null default 'draft',
  order_date date not null default current_date,
  expected_date date,
  subtotal numeric(14,2) not null default 0,
  tax_total numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  line_total numeric(14,2) generated always as (quantity * unit_cost) stored
);
create table if not exists public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  order_number text not null unique,
  status public.wf_order_status not null default 'draft',
  order_date date not null default current_date,
  due_date date,
  subtotal numeric(14,2) not null default 0,
  tax_total numeric(14,2) not null default 0,
  discount_total numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  payment_status public.wf_payment_status not null default 'pending',
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.sales_order_items (
  id uuid primary key default gen_random_uuid(),
  sales_order_id uuid not null references public.sales_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  line_total numeric(14,2) generated always as (quantity * unit_price) stored
);
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  sales_order_id uuid not null unique references public.sales_orders(id) on delete restrict,
  invoice_number text not null unique,
  issued_at date not null default current_date,
  due_at date,
  total numeric(14,2) not null check (total >= 0),
  status public.wf_payment_status not null default 'pending',
  created_at timestamptz not null default now()
);
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text,
  reference text,
  paid_at timestamptz not null default now(),
  received_by uuid references public.profiles(id) on delete set null
);
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  table_name text not null,
  record_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.current_app_role()
returns public.app_role language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() and is_active = true $$;

create or replace function public.has_any_role(roles public.app_role[])
returns boolean language sql stable security definer set search_path = public
as $$ select auth.uid() is not null and exists (select 1 from public.profiles where id = auth.uid() and is_active = true and role = any(roles)) $$;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at = now(); return new; end $$;

do $$ declare t text; begin
  foreach t in array array['profiles','suppliers','customers','products','purchase_orders','sales_orders'] loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I',t,t);
    execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',t,t);
  end loop;
end $$;

create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public
as $$ begin
  insert into public.profiles(id,full_name,role)
  values(new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), 'sales_staff')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created_wholesaleflow on auth.users;
create trigger on_auth_user_created_wholesaleflow after insert on auth.users
for each row execute function public.handle_new_auth_user();

create or replace function public.apply_stock_movement()
returns trigger language plpgsql security definer set search_path = public
as $$ declare new_qty integer; begin
  update public.products set quantity_on_hand = quantity_on_hand + new.quantity_delta
  where id = new.product_id returning quantity_on_hand into new_qty;
  if new_qty is null then raise exception 'Product not found'; end if;
  if new_qty < 0 then raise exception 'Insufficient stock for product %', new.product_id; end if;
  return new;
end $$;
drop trigger if exists stock_movement_apply on public.stock_movements;
create trigger stock_movement_apply before insert on public.stock_movements
for each row execute function public.apply_stock_movement();

create or replace view public.inventory_summary as
select p.id,p.sku,p.name,p.unit,p.quantity_on_hand,p.reorder_level,p.unit_price,p.cost_price,
       (p.quantity_on_hand <= p.reorder_level) as is_low_stock,
       c.name as category_name
from public.products p left join public.categories c on c.id = p.category_id
where p.is_active = true;

create or replace view public.sales_summary as
select date_trunc('month', order_date)::date as month,
       count(*) as order_count,
       coalesce(sum(total) filter (where status <> 'cancelled'),0) as gross_sales
from public.sales_orders
group by 1;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.suppliers enable row level security;
alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.stock_movements enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.sales_orders enable row level security;
alter table public.sales_order_items enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: users can read their own profile; administrators/managers can read team profiles.
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
using (id = auth.uid() or public.has_any_role(array['administrator','manager']::public.app_role[]));
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());

-- Authenticated operational access. Fine-grained role separation should be tightened before production rollout.
do $$ declare t text; begin
  foreach t in array array['categories','suppliers','customers','products','stock_movements','purchase_orders','purchase_order_items','sales_orders','sales_order_items','invoices','payments'] loop
    execute format('drop policy if exists %I_authenticated_read on public.%I',t,t);
    execute format('create policy %I_authenticated_read on public.%I for select to authenticated using (true)',t,t);
  end loop;
end $$;
create policy categories_admin_manage on public.categories for all to authenticated
using (public.has_any_role(array['administrator','manager']::public.app_role[]))
with check (public.has_any_role(array['administrator','manager']::public.app_role[]));
create policy products_staff_manage on public.products for all to authenticated
using (public.has_any_role(array['administrator','manager','inventory_staff']::public.app_role[]))
with check (public.has_any_role(array['administrator','manager','inventory_staff']::public.app_role[]));
create policy stock_staff_manage on public.stock_movements for all to authenticated
using (public.has_any_role(array['administrator','manager','inventory_staff']::public.app_role[]))
with check (public.has_any_role(array['administrator','manager','inventory_staff']::public.app_role[]));
create policy suppliers_manager_manage on public.suppliers for all to authenticated
using (public.has_any_role(array['administrator','manager','inventory_staff']::public.app_role[]))
with check (public.has_any_role(array['administrator','manager','inventory_staff']::public.app_role[]));
create policy customers_sales_manage on public.customers for all to authenticated
using (public.has_any_role(array['administrator','manager','sales_staff']::public.app_role[]))
with check (public.has_any_role(array['administrator','manager','sales_staff']::public.app_role[]));
create policy purchases_manager_manage on public.purchase_orders for all to authenticated
using (public.has_any_role(array['administrator','manager','inventory_staff']::public.app_role[]))
with check (public.has_any_role(array['administrator','manager','inventory_staff']::public.app_role[]));
create policy purchase_items_manager_manage on public.purchase_order_items for all to authenticated
using (public.has_any_role(array['administrator','manager','inventory_staff']::public.app_role[]))
with check (public.has_any_role(array['administrator','manager','inventory_staff']::public.app_role[]));
create policy sales_staff_manage on public.sales_orders for all to authenticated
using (public.has_any_role(array['administrator','manager','sales_staff']::public.app_role[]))
with check (public.has_any_role(array['administrator','manager','sales_staff']::public.app_role[]));
create policy sales_items_staff_manage on public.sales_order_items for all to authenticated
using (public.has_any_role(array['administrator','manager','sales_staff']::public.app_role[]))
with check (public.has_any_role(array['administrator','manager','sales_staff']::public.app_role[]));
create policy invoices_staff_manage on public.invoices for all to authenticated
using (public.has_any_role(array['administrator','manager','sales_staff']::public.app_role[]))
with check (public.has_any_role(array['administrator','manager','sales_staff']::public.app_role[]));
create policy payments_staff_manage on public.payments for all to authenticated
using (public.has_any_role(array['administrator','manager','sales_staff']::public.app_role[]))
with check (public.has_any_role(array['administrator','manager','sales_staff']::public.app_role[]));
create policy audit_admin_read on public.audit_logs for select to authenticated
using (public.has_any_role(array['administrator']::public.app_role[]));
create policy audit_admin_insert on public.audit_logs for insert to authenticated
with check (public.has_any_role(array['administrator','manager']::public.app_role[]));

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles,public.categories,public.suppliers,public.customers,public.products,public.stock_movements,public.purchase_orders,public.purchase_order_items,public.sales_orders,public.sales_order_items,public.invoices,public.payments,public.audit_logs to authenticated;
grant select on public.inventory_summary,public.sales_summary to authenticated;
