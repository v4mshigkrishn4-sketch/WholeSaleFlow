-- Customer self-service ordering. The database derives the customer, prices and totals.
create or replace function private.place_customer_order(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_customer_id uuid;
  v_order_id uuid;
  v_order_number text;
  v_total numeric(14,2);
  v_item_count integer;
  v_invalid_count integer;
begin
  if auth.uid() is null or private.current_app_role() <> 'customer' then
    raise exception 'Only an authenticated customer may place an order';
  end if;

  v_customer_id := private.current_customer_id();
  if v_customer_id is null or not exists (
    select 1 from public.customers c where c.id=v_customer_id and c.is_active=true
  ) then
    raise exception 'Your customer account is inactive or not linked';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items)=0 then
    raise exception 'Add at least one product to your order';
  end if;

  select count(*) into v_item_count from jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer);
  if v_item_count=0 or v_item_count>100 then raise exception 'Order must contain between 1 and 100 line items'; end if;

  select count(*) into v_invalid_count
  from jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer)
  left join public.products p on p.id=x.product_id and p.is_active=true
  where x.product_id is null or x.quantity is null or x.quantity<=0 or p.id is null;
  if v_invalid_count>0 then raise exception 'One or more products are unavailable or have an invalid quantity'; end if;

  if exists (
    select 1 from (
      select product_id,sum(quantity)::integer as quantity
      from jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer)
      group by product_id
    ) x join public.products p on p.id=x.product_id
    where p.quantity_on_hand < x.quantity
  ) then raise exception 'Requested quantity exceeds currently available stock'; end if;

  select coalesce(sum(x.quantity*p.unit_price),0)::numeric(14,2)
  into v_total
  from jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer)
  join public.products p on p.id=x.product_id and p.is_active=true;

  v_order_number := 'SO-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  insert into public.sales_orders(customer_id,order_number,status,subtotal,total,payment_status,notes,created_by)
  values(v_customer_id,v_order_number,'submitted',v_total,v_total,'pending','Placed through customer portal',auth.uid())
  returning id into v_order_id;

  insert into public.sales_order_items(sales_order_id,product_id,quantity,unit_price)
  select v_order_id,x.product_id,x.quantity,p.unit_price
  from jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer)
  join public.products p on p.id=x.product_id and p.is_active=true;

  return jsonb_build_object('success',true,'order_id',v_order_id,'order_number',v_order_number,'total',v_total);
end;
$$;
revoke all on function private.place_customer_order(jsonb) from public, anon;
grant execute on function private.place_customer_order(jsonb) to authenticated;

create or replace function public.place_customer_order(p_items jsonb)
returns jsonb
language sql
security invoker
set search_path = public, private
as $$ select private.place_customer_order(p_items) $$;
revoke all on function public.place_customer_order(jsonb) from public, anon;
grant execute on function public.place_customer_order(jsonb) to authenticated;
