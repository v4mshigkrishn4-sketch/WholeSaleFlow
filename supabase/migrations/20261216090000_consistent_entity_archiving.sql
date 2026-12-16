-- Consistent soft-removal for products, customers and suppliers.
-- Transactional history is retained; archived customer logins are disabled.
create or replace function private.archive_business_record(p_table text,p_id uuid)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,private as $$
declare v_role text; v_rows integer; v_label text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  v_role:=private.current_app_role()::text;
  if p_table not in ('products','customers','suppliers') then raise exception 'Unsupported record type'; end if;
  if p_table='products' then
    if v_role not in ('administrator','inventory_staff') then raise exception 'Not permitted to remove products'; end if;
    update public.products set is_active=false,updated_at=now() where id=p_id and is_active=true;
    get diagnostics v_rows=row_count;
    v_label:='Product';
  elsif p_table='customers' then
    if v_role not in ('administrator','sales_staff') then raise exception 'Not permitted to remove customers'; end if;
    update public.customers set is_active=false,updated_at=now() where id=p_id and is_active=true;
    get diagnostics v_rows=row_count;
    v_label:='Customer';
    update public.profiles set is_active=false,updated_at=now() where customer_id=p_id and role='customer';
  else
    if v_role not in ('administrator','inventory_staff') then raise exception 'Not permitted to remove suppliers'; end if;
    update public.suppliers set is_active=false,updated_at=now() where id=p_id and is_active=true;
    get diagnostics v_rows=row_count;
    v_label:='Supplier';
  end if;
  if v_rows=0 then raise exception '% not found or already removed',v_label; end if;
  return jsonb_build_object('table',p_table,'id',p_id,'archived',true);
end $$;
revoke all on function private.archive_business_record(text,uuid) from public,anon;
grant execute on function private.archive_business_record(text,uuid) to authenticated;

create or replace function public.remove_business_record(p_table text,p_id uuid)
returns jsonb language sql security invoker
set search_path=pg_catalog,public,private
as $$ select private.archive_business_record(p_table,p_id) $$;
revoke all on function public.remove_business_record(text,uuid) from public,anon;
grant execute on function public.remove_business_record(text,uuid) to authenticated;