begin;
-- Deployed databases and the repository bootstrap use different transaction type labels.
alter table public.financial_transactions drop constraint if exists financial_transactions_type_check,
 add constraint financial_transactions_type_check check(type in ('income','expense','receita','despesa'));
alter table public.financial_transactions drop constraint if exists financial_transactions_status_check,
 add constraint financial_transactions_status_check check(status in ('pendente','pago','parcial','cancelado'));
-- Historical clients encoded the payment ledger inside the description. Reject malformed data before enabling writes.
do $$ declare r record; meta jsonb;
begin
 for r in select id,description from public.financial_transactions where description like '%<!--CASTELLO_FIN_META:%' loop
 meta:=substring(r.description from '<!--CASTELLO_FIN_META:(.*)-->')::jsonb;
 if meta is null then raise exception 'Metadados financeiros inválidos em %',r.id; end if;
 update public.financial_transactions set title=coalesce(nullif(meta->>'title',''),title),status=coalesce(meta->>'status',status),
 paid_amount=coalesce((meta->>'paid_amount')::numeric,paid_amount),installments=coalesce(meta->'installments',installments),
 receipt_url=coalesce(meta->>'receipt_url',receipt_url) where id=r.id;
 end loop;
end $$;

-- The public portal uses accident dates to compute days since the last incident.
alter function public.get_public_site_portal(text) rename to get_public_site_portal_internal;
alter function public.get_public_site_portal_internal(text) set schema private;
revoke all on function private.get_public_site_portal_internal(text) from public,anon,authenticated;
create function public.get_public_site_portal(p_share_code text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare portal jsonb:=private.get_public_site_portal_internal(p_share_code); logs jsonb; accidents jsonb;
begin
 if portal is null then return null; end if;
 select coalesce(jsonb_agg(d-'notes'),'[]'::jsonb) into logs from jsonb_array_elements(portal->'daily_logs') d
 where coalesce(d->>'notes','') not like '%CASTELLO_ACCIDENT:%' and coalesce(d->>'summary','') not like '[SST_ACIDENTE]%';
 select coalesce(jsonb_agg(jsonb_build_object('id',a->'id','accident_date',a->'accident_date')),'[]'::jsonb)
 into accidents from jsonb_array_elements(portal->'accidents') a;
 return portal||jsonb_build_object('site',(portal->'site')-array['cost_budget','additional_forecast_cost'],
 'daily_logs',logs,'accidents',accidents);
end $$;
revoke all on function public.get_public_site_portal(text) from public;
grant execute on function public.get_public_site_portal(text) to authenticated,anon;
update private.access_rollout set enabled=true where singleton;
notify pgrst,'reload schema';
commit;
