-- Castello | PINs dos funcionários do lote fictício de samukactto@gmail.com.
-- Execute no SQL Editor. O resultado lista os funcionários que receberam PIN.
with funcionarios_demo as (
  select c.id as empresa_id,
         md5('castello-demo-v1:' || c.id || ':funcionario:' || f.n)::uuid as funcionario_id
  from auth.users u
  join public.companies c on c.owner_auth_id = u.id
  cross join generate_series(1, 12) as f(n)
  where lower(u.email) = 'samukactto@gmail.com' and u.deleted_at is null
)
update public.profiles p
set access_code = lpad(
  (('x' || substr(gen_random_uuid()::text, 1, 7))::bit(28)::integer % 1000000)::text, 6, '0'
)
from funcionarios_demo d
where p.company_id = d.empresa_id and p.id = d.funcionario_id
  and p.role = 'funcionario' and p.auth_user_id is null
  and (p.access_code is null or p.access_code = '')
returning p.full_name as funcionario;
