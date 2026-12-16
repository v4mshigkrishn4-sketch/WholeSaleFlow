alter table public.customers add column if not exists is_active boolean not null default true;
alter table public.suppliers add column if not exists is_active boolean not null default true;
create index if not exists customers_is_active_idx on public.customers(is_active);
create index if not exists suppliers_is_active_idx on public.suppliers(is_active);
