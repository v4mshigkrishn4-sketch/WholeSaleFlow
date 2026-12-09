-- Harden function execution and ensure summary views respect underlying RLS.
alter view public.inventory_summary set (security_invoker = true);
alter view public.sales_summary set (security_invoker = true);

revoke all on function public.apply_stock_movement() from public, anon, authenticated;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.prevent_profile_role_escalation() from public, anon, authenticated;

revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated;

revoke all on function public.has_any_role(public.app_role[]) from public, anon;
grant execute on function public.has_any_role(public.app_role[]) to authenticated;
