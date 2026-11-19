-- =============================================================================
-- 1000 QUOTE — price a cart with EXACTLY the same rules as place_order()
-- (discounts, zone fee, free-delivery threshold, tax, availability) without
-- saving anything: the order is created inside a sub-transaction and rolled back.
-- =============================================================================
create or replace function public.quote_order(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res   jsonb;
  v_quote jsonb;
begin
  begin
    v_res := public.place_order(p);
    select jsonb_build_object(
      'subtotal', o.subtotal, 'discount_amount', o.discount_amount, 'delivery_fee', o.delivery_fee,
      'tax_amount', o.tax_amount, 'total', o.total, 'estimated_ready_at', o.estimated_ready_at,
      'lines', coalesce((select jsonb_agg(jsonb_build_object(
                  'product_id', i.product_id, 'variant_id', i.variant_id, 'name', i.product_name,
                  'variant', i.variant_name, 'unit_price', i.unit_price, 'quantity', i.quantity,
                  'line_total', i.line_total) order by i.created_at)
                from public.order_items i where i.order_id = o.id), '[]'::jsonb))
      into v_quote
      from public.orders o where o.id = (v_res->>'order_id')::uuid;
    raise exception 'QUOTE_ROLLBACK';
  exception when others then
    if sqlerrm = 'QUOTE_ROLLBACK' then
      return v_quote;
    end if;
    raise;
  end;
end;
$$;
revoke execute on function public.quote_order(jsonb) from public, anon, authenticated;
grant execute on function public.quote_order(jsonb) to service_role;
