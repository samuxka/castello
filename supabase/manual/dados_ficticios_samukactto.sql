-- Castello | Dados fictícios para samukactto@gmail.com
-- Copie o ficheiro inteiro para o SQL Editor do projeto e clique em Run.
-- A conta já deve ser proprietária de uma empresa cadastrada no Castello.
-- A carga é atómica. Executá-la novamente não duplica o lote nem altera registos existentes.
-- Para preencher PINs em falta numa carga anterior, use corrigir_pins_ficticios_samukactto.sql.

begin;
set local timezone = 'Europe/Lisbon';

do $carga$
declare
  email_alvo constant text := 'samukactto@gmail.com';
  marca constant text := '[DEMO]';
  empresa_id uuid;
  empresa_nome text;
  data_base date := current_date;
  inicio_mes date;
  prefixo text;
  linha record;
  i integer;
  j integer;
  responsavel integer;
  dia date;
  vencimento date;
  valor_pago numeric(14, 2);
  situacao text;
  pagamento date;
  obra_financeiro public.financial_transactions.site_id%type;
  id_financeiro public.financial_transactions.id%type;
  funcionarios uuid[] := '{}';
  nomes text[] := '{}';
  obras uuid[] := '{}';
  nomes_obras text[] := '{}';
  clientes text[] := '{}';
  equipas text[] := '{}';
  nomes_equipas text[] := '{}';
  veiculos text[] := '{}';
  matriculas text[] := '{}';
  fiscais text[] := array['Fiscalização Litoral Exemplo', 'Gabinete Técnico Horizonte Exemplo'];
begin
  begin
    select c.id, c.name into strict empresa_id, empresa_nome
    from auth.users u
    join public.companies c on c.owner_auth_id = u.id
    where lower(u.email) = lower(email_alvo) and u.deleted_at is null
    for update of c;
  exception
    when no_data_found then
      raise exception 'Nenhuma empresa vinculada como proprietária à conta %. Conclua o cadastro da empresa primeiro.', email_alvo;
    when too_many_rows then
      raise exception 'Mais de uma empresa corresponde à conta %. A carga foi cancelada.', email_alvo;
  end;

  -- As chaves são estáveis e específicas da empresa. A data inicial fica ancorada
  -- no primeiro perfil deste lote, inclusive se a carga for executada noutro mês.
  prefixo := 'castello-demo-v1:' || empresa_id || ':';
  select coalesce(
    (select p.created_at::date from public.profiles p
     where p.id = md5(prefixo || 'funcionario:1')::uuid and p.company_id = empresa_id),
    data_base
  ) into data_base;
  inicio_mes := date_trunc('month', data_base)::date;

  -- 12 colaboradores sem contas de autenticação ou e-mails reais.
  for linha in
    select * from (values
      (1, 'Rui Monteiro', 'Encarregado de estruturas', 23.50),
      (2, 'Tiago Ramos', 'Armador de ferro', 17.50),
      (3, 'Inês Valente', 'Técnica de segurança', 20.25),
      (4, 'Nuno Faria', 'Pedreiro', 17.75),
      (5, 'Marta Correia', 'Encarregada de instalações', 24.00),
      (6, 'João Almeida', 'Eletricista', 19.50),
      (7, 'Daniel Lopes', 'Canalizador', 19.25),
      (8, 'Sara Martins', 'Técnica de AVAC', 21.00),
      (9, 'Ana Ferreira', 'Encarregada de acabamentos', 23.75),
      (10, 'Miguel Pires', 'Pintor', 16.50),
      (11, 'Lúcia Neves', 'Ladrilhadora', 18.00),
      (12, 'André Silva', 'Operador de equipamentos', 18.75)
    ) as f(n, nome, cargo, tarifa)
    order by n
  loop
    funcionarios[linha.n] := md5(prefixo || 'funcionario:' || linha.n)::uuid;
    nomes[linha.n] := marca || ' ' || linha.nome;

    insert into public.profiles
      (id, company_id, full_name, email, access_code, role, job_title, hourly_rate, monthly_target_hours,
       admission_date, is_active, created_at)
    values
      (funcionarios[linha.n], empresa_id, nomes[linha.n],
       format('colaborador-%s@%s.castello.invalid', linha.n, empresa_id),
       lpad((('x' || substr(gen_random_uuid()::text, 1, 7))::bit(28)::integer % 1000000)::text, 6, '0'),
       'funcionario', linha.cargo, linha.tarifa, 176, inicio_mes - 230 + linha.n,
       true, data_base::timestamptz)
    on conflict (id) do nothing;
  end loop;

  -- 4 obras, com valor contratado e orçamento de custos distintos.
  for linha in
    select * from (values
      (1, 'Residencial Alameda Norte', 'Lisboa', 'Habitação Norte Exemplo', 'ativa', 325000, 246000, -220, 100, 'Construção de um edifício residencial.'),
      (2, 'Centro Logístico do Tejo', 'Loures', 'Logística Tejo Exemplo', 'ativa', 410000, 302000, -203, 140, 'Instalações técnicas e remodelação de um armazém.'),
      (3, 'Reabilitação Pátio das Flores', 'Sintra', 'Património das Flores Exemplo', 'ativa', 125000, 90000, -99, 45, 'Reabilitação de interiores e acabamentos.'),
      (4, 'Escritórios Miradouro Sul', 'Almada', 'Miradouro Sul Exemplo', 'concluida', 74000, 54500, -211, -114, 'Remodelação de escritórios e receção.'))
      as o(n, nome, localidade, cliente, estado, contrato, custo, inicio, fim, descricao)
  loop
    obras[linha.n] := md5(prefixo || 'obra:' || linha.n)::uuid;
    nomes_obras[linha.n] := marca || ' ' || linha.nome;
    clientes[linha.n] := linha.cliente;
    responsavel := case linha.n when 4 then 9 else 4 * (linha.n - 1) + 1 end;

    insert into public.construction_sites
      (id, company_id, name, address, manager_id, manager_name, status, budget,
       contracted_value, cost_budget, client_name, description, start_date, expected_end_date)
    values
      (obras[linha.n], empresa_id, nomes_obras[linha.n], linha.localidade || ' · local fictício',
       funcionarios[responsavel], nomes[responsavel], linha.estado, linha.custo, linha.contrato, linha.custo,
       linha.cliente, linha.descricao, inicio_mes + linha.inicio, inicio_mes + linha.fim)
    on conflict (id) do nothing;
  end loop;

  nomes_equipas := array[marca || ' Estruturas', marca || ' Instalações', marca || ' Acabamentos'];
  for i in 1..3 loop
    responsavel := 4 * (i - 1) + 1;
    j := responsavel + 3;
    equipas[i] := md5(prefixo || 'equipa:' || i)::uuid::text;

    insert into public.teams
      (id, company_id, name, leader_id, leader_name, member_ids, member_names, current_site_id,
       current_site_name, allocated_at, allocation_start_time, allocation_end_time, specialties, notes)
    values
      (equipas[i], empresa_id, nomes_equipas[i], funcionarios[responsavel]::text, nomes[responsavel],
       array(select membro::text from unnest(funcionarios[responsavel:j]) as u(membro)),
       nomes[responsavel:j], obras[i], nomes_obras[i], (data_base - 14)::timestamptz,
       '08:00', '17:00', case i when 1 then array['Betão', 'Alvenaria']
                                when 2 then array['Eletricidade', 'AVAC']
                                else array['Pintura', 'Revestimentos'] end,
       'Equipa fictícia para demonstração.')
    on conflict (id) do nothing;
  end loop;

  -- Frota, manutenções e registos de utilização.
  for linha in
    select * from (values
      (1, 'Renault', 'Master', 2022, 'furgao', 67250, 'em_servico', 1, 1),
      (2, 'Ford', 'Transit Custom', 2021, 'furgao', 88340, 'em_servico', 2, 5),
      (3, 'Toyota', 'Hilux', 2023, 'pickup', 39720, 'em_servico', 3, 12),
      (4, 'Fiat', 'Ducato', 2020, 'furgao', 112600, 'em_manutencao', null, null),
      (5, 'Peugeot', 'Partner', 2019, 'comercial_ligeiro', 131480, 'parada', null, null)
    ) as v(n, marca_veiculo, modelo, ano, tipo, km, estado, obra, motorista)
  loop
    veiculos[linha.n] := md5(prefixo || 'veiculo:' || linha.n)::uuid::text;
    matriculas[linha.n] := format('DEMO-%s', lpad(linha.n::text, 2, '0'));

    insert into public.vehicles
      (id, company_id, license_plate, brand, model, year, vehicle_type, current_km, status,
       assigned_driver_id, assigned_driver_name, assigned_site_id, assigned_site_name,
       next_inspection_date, next_maintenance_km, insurance_expiry_date, notes)
    values
      (veiculos[linha.n], empresa_id, matriculas[linha.n], linha.marca_veiculo, linha.modelo, linha.ano,
       linha.tipo, linha.km, linha.estado, funcionarios[linha.motorista]::text, nomes[linha.motorista],
       obras[linha.obra]::text, nomes_obras[linha.obra], data_base + 30 + linha.n * 15,
       linha.km + 7500, data_base + 120 + linha.n * 6, 'Matrícula e quilometragem fictícias.')
    on conflict (id) do nothing;

    insert into public.vehicle_maintenance_records
      (id, company_id, vehicle_id, item_type, title, performed_at, performed_km, next_due_km, cost, service_provider)
    values
      (md5(prefixo || 'manutencao:' || linha.n)::uuid::text, empresa_id, veiculos[linha.n],
       'revisao_geral', marca || ' Revisão programada', data_base - 27 - linha.n, linha.km - 2500,
       linha.km + 7500, 130 + linha.n * 37.50, 'Oficina Motor Exemplo')
    on conflict (id) do nothing;

    if linha.motorista is not null then
      insert into public.vehicle_reports
        (id, company_id, vehicle_id, vehicle_plate, employee_id, employee_name, report_type,
         description, current_km, created_at)
      values
        (md5(prefixo || 'relatorio-veiculo:' || linha.n)::uuid::text, empresa_id, veiculos[linha.n],
         matriculas[linha.n], funcionarios[linha.motorista]::text, nomes[linha.motorista],
         'abastecimento', marca || ' Abastecimento no regresso da obra.', linha.km - 200, data_base - 3)
      on conflict (id) do nothing;
    end if;
  end loop;

  -- As quantidades nas carrinhas correspondem às saídas do armazém.
  for linha in
    select * from (values
      (1, 'Cimento Portland · saco de 25 kg', 'materiais_consumiveis', 180, 0, 6.85, 'A-01', null),
      (2, 'Argamassa de assentamento · saco de 25 kg', 'materiais_consumiveis', 96, 0, 9.40, 'A-02', null),
      (3, 'Tijolo cerâmico · 30 × 20 × 11 cm', 'materiais_consumiveis', 900, 0, 0.78, 'Pátio', null),
      (4, 'Placa de gesso laminado · 12,5 mm', 'materiais_consumiveis', 84, 0, 12.60, 'B-01', null),
      (5, 'Cabo elétrico · rolo de 100 m', 'materiais_consumiveis', 28, 4, 64.50, 'C-01', 2),
      (6, 'Tubo PVC · Ø 110 mm', 'materiais_consumiveis', 120, 0, 8.90, 'C-02', null),
      (7, 'Capacete de segurança', 'seguranca_epis', 30, 8, 15.90, 'D-01', 1),
      (8, 'Óculos de proteção', 'seguranca_epis', 40, 0, 5.80, 'D-01', null),
      (9, 'Luvas de proteção · par', 'seguranca_epis', 75, 0, 3.40, 'D-02', null),
      (10, 'Berbequim sem fios', 'ferramentas', 6, 2, 159.00, 'E-01', 2),
      (11, 'Nível laser', 'ferramentas', 4, 1, 245.00, 'E-02', 3),
      (12, 'Betoneira · 160 L', 'maquinas_equipamentos', 3, 0, 489.00, 'Pátio', null)
    ) as m(n, nome, categoria, total, reservado, preco, localizacao, veiculo)
  loop
    insert into public.inventory_items
      (id, company_id, name, category, total_quantity, allocated_quantity, available_quantity,
       condition, unit_price, supplier, location, allocated_site_name)
    values
      (md5(prefixo || 'material:' || linha.n)::uuid::text, empresa_id, marca || ' ' || linha.nome,
       linha.categoria, linha.total, linha.reservado, linha.total - linha.reservado, 'bom',
       linha.preco, 'Materiais Atlântico Exemplo', 'Armazém Central / ' || linha.localizacao,
       case when linha.veiculo is not null then 'Carrinha ' || matriculas[linha.veiculo] end)
    on conflict (id) do nothing;

    if linha.veiculo is not null then
      i := linha.veiculo;
      responsavel := case i when 1 then 1 when 2 then 5 else 12 end;

      insert into public.vehicle_inventory_items
        (id, vehicle_id, item_id, item_name, category, quantity, condition)
      values
        (md5(prefixo || 'stock-frota:' || linha.n)::uuid::text, veiculos[i],
         md5(prefixo || 'material:' || linha.n)::uuid::text, marca || ' ' || linha.nome,
         linha.categoria, linha.reservado, 'bom')
      on conflict (id) do nothing;

      insert into public.inventory_movements
        (id, company_id, vehicle_id, vehicle_plate, item_id, item_name, employee_id,
         employee_name, movement_type, quantity, "timestamp", notes)
      values
        (md5(prefixo || 'movimento:' || linha.n)::uuid::text, empresa_id, veiculos[i], matriculas[i],
         md5(prefixo || 'material:' || linha.n)::uuid::text, marca || ' ' || linha.nome,
         funcionarios[responsavel]::text, nomes[responsavel], 'carregar', linha.reservado,
         (data_base - 8 + time '08:00')::timestamptz, 'Material carregado no armazém central.')
      on conflict (id) do nothing;
    end if;
  end loop;

  -- Cinco lançamentos em cada um dos 6 meses completos, mais 2 vencimentos futuros.
  for linha in
    select mes, f.*
    from generate_series(-6, -1) as meses(mes)
    cross join lateral (values
      (1, 1, 5, 'receita', 'receita_medicao', 'Faturação de avanço', 16000 + (mes + 6) * 950, 'cliente', clientes[1]),
      (2, 2, 8, 'receita', 'adiantamento_cliente', 'Prestação contratual', 14000 + (mes + 6) * 750, 'cliente', clientes[2]),
      (3, 1, 12, 'despesa', 'custo_materiais', 'Materiais de construção', 4100 + (mes + 6) * 215, 'fornecedor', 'Materiais Atlântico Exemplo'),
      (4, 2, 20, 'despesa', 'custo_subempreitadas', 'Instalações técnicas', 5900 + (mes + 6) * 360, 'subempreiteiro', 'Instalações Delta Exemplo'),
      (5, null, 25, 'despesa', 'transporte_logistica', 'Combustível e portagens', 720 + (mes + 6) * 44, 'fornecedor', 'Transportes Litoral Exemplo')
    ) as f(n, obra, dia_mes, tipo, categoria, titulo, valor, entidade_tipo, entidade)
    union all
    select 1, f.* from (values
      (1, 3, 10, 'receita', 'trabalhos_adicionais', 'Revestimentos complementares', 8500, 'cliente', clientes[3]),
      (2, 3, 17, 'despesa', 'custo_materiais', 'Lote de revestimentos', 3200, 'fornecedor', 'Materiais Atlântico Exemplo')
    ) as f(n, obra, dia_mes, tipo, categoria, titulo, valor, entidade_tipo, entidade)
  loop
    id_financeiro := md5(prefixo || format('financeiro:%s:%s', linha.mes, linha.n))::uuid;
    obra_financeiro := obras[linha.obra];
    vencimento := (inicio_mes + make_interval(months => linha.mes))::date + linha.dia_mes - 1;
    situacao := case when linha.mes > 0 then 'pendente'
                     when linha.mes = -1 and linha.n = 1 then 'parcial'
                     when linha.mes = -1 and linha.n = 4 then 'pendente'
                     else 'pago' end;
    valor_pago := case situacao when 'pago' then linha.valor when 'parcial' then linha.valor * 0.45 else 0 end;
    pagamento := case when valor_pago > 0 then vencimento - 1 end;

    insert into public.financial_transactions
      (id, company_id, site_id, site_name, type, category, title, description, amount,
       paid_amount, due_date, payment_date, status, payment_method, entity_type, entity_name,
       invoice_number, source_module, is_committed, installments, created_at)
    values
      (id_financeiro, empresa_id, obra_financeiro, nomes_obras[linha.obra], linha.tipo,
       linha.categoria, marca || ' ' || linha.titulo, 'Lançamento fictício para demonstração.',
       linha.valor, valor_pago, vencimento, pagamento, situacao,
       case when valor_pago > 0 then 'transferencia' end, linha.entidade_tipo, linha.entidade,
       format('DEMO-%s-%s', to_char(vencimento, 'YYYYMM'), linha.n), 'manual',
       linha.tipo = 'despesa' and situacao = 'pendente',
       case when situacao = 'parcial' then jsonb_build_array(jsonb_build_object(
         'id', id_financeiro::text || '-1', 'amount', valor_pago, 'payment_date', pagamento,
         'payment_method', 'transferencia', 'created_at', pagamento::timestamptz
       )) else '[]'::jsonb end, least(vencimento - 4, data_base)::timestamptz)
    on conflict (id) do nothing;
  end loop;

  -- Tarefas, diário de obra e agenda.
  for linha in
    select * from (values
      (1, 1, 'Preparar cofragem da laje', 100),
      (2, 1, 'Montar armaduras do piso 2', 65),
      (3, 1, 'Conferir cotas com a fiscalização', 0),
      (4, 2, 'Fixar caminhos de cabos', 100),
      (5, 2, 'Instalar quadros de distribuição', 55),
      (6, 2, 'Testar ventilação do armazém', 0),
      (7, 3, 'Proteger pavimentos e vãos', 100),
      (8, 3, 'Aplicar primário nas paredes', 40),
      (9, 3, 'Assentar revestimento da receção', 0),
      (10, 4, 'Efetuar vistoria de entrega', 100),
      (11, 4, 'Corrigir os remates do rodapé', 100),
      (12, 4, 'Entregar o auto de receção', 100)
    ) as t(n, obra, titulo, andamento)
  loop
    i := linha.obra;
    j := case when i = 4 then 3 else i end;
    responsavel := 4 * (j - 1) + 1;
    dia := case when i = 4 then inicio_mes - 114
                when linha.andamento = 100 then data_base - 4
                else data_base + 4 + linha.n end;
    insert into public.site_tasks
      (id, company_id, site_id, title, assigned_to_name, assigned_team_id, assigned_team_name,
       status, execution_status, progress, priority, start_date, due_date, planned_hours,
       completed_by_name, completed_at, confirmed_by_name, confirmed_at, created_at)
    values
      (md5(prefixo || 'tarefa:' || linha.n)::uuid, empresa_id, obras[i], marca || ' ' || linha.titulo,
       nomes[responsavel], equipas[j], nomes_equipas[j],
       case when linha.andamento = 100 then 'confirmada_chefe' else 'pendente' end,
       case when linha.andamento = 100 then 'concluida'
            when linha.andamento > 0 then 'em_execucao' else 'pendente' end,
       linha.andamento, case when linha.andamento = 0 then 'alta' else 'media' end,
       least(dia - 2, data_base), dia, 4 + linha.n * 2,
       case when linha.andamento = 100 then nomes[responsavel + 1] end,
       case when linha.andamento = 100 then dia + time '15:30' end,
       case when linha.andamento = 100 then nomes[responsavel] end,
       case when linha.andamento = 100 then dia + time '16:00' end,
       least(dia - 3, data_base)::timestamptz)
    on conflict (id) do nothing;
  end loop;

  for i in 1..4 loop
    for j in 1..3 loop
      dia := case when i = 4 then inicio_mes - 114 - (3 - j) * 7 else data_base - j * 7 end;
      insert into public.site_daily_logs
        (id, site_id, log_date, summary, weather, workers_count, created_at)
      values
        (md5(prefixo || format('diario:%s:%s', i, j))::uuid, obras[i], dia,
         marca || ' ' || (array[
           'Conferência das armaduras e preparação da betonagem.',
           'Montagem de condutas e inspeção dos pontos elétricos.',
           'Lixagem de paredes e preparação das zonas de circulação.',
           'Vistoria de acabamentos e verificação com o cliente.'
         ])[i], (array['Céu limpo', 'Nublado', 'Chuva fraca'])[j], 4, dia + time '17:15')
      on conflict (id) do nothing;
    end loop;
  end loop;

  for i in 1..3 loop
    responsavel := 4 * (i - 1) + 1;
    for j in 1..2 loop
      insert into public.calendar_events
        (id, company_id, title, description, event_date, start_time, end_time, category,
         site_id, site_name, assigned_employee_id, assigned_employee_name, location)
      values
        (md5(prefixo || format('agenda:%s:%s', i, j))::uuid::text, empresa_id,
         marca || case j when 1 then ' Vistoria com a fiscalização' else ' Entrega de materiais' end,
         case j when 1 then fiscais[1 + (i % 2)] else 'Materiais Atlântico Exemplo' end,
         data_base + i + j * 6, '09:00', '10:00', case j when 1 then 'inspecao' else 'material' end,
         obras[i]::text, nomes_obras[i], funcionarios[responsavel]::text, nomes[responsavel],
         nomes_obras[i])
      on conflict (id) do nothing;
    end loop;
  end loop;

  -- Picagens completas nos cinco dias úteis anteriores à data da carga.
  insert into public.time_entries
    (company_id, employee_id, site_id, entry_type, status, validated_at, recorded_at, work_date,
     notes, created_at)
  select empresa_id, funcionarios[e.n], obras[1 + (e.n - 1) / 4], ponto.tipo, 'aprovado',
         (dia_util.data + time '17:30')::timestamptz, (dia_util.data + ponto.hora)::timestamptz,
         dia_util.data, marca || ' Picagem fictícia', (dia_util.data + ponto.hora)::timestamptz
  from generate_series(1, 12) as e(n)
  cross join (
    select data_base - dias.n as data from generate_series(1, 10) as dias(n)
    where extract(isodow from data_base - dias.n) <= 5
    order by dias.n limit 5
  ) as dia_util
  cross join (values ('entrada', time '08:00'), ('almoco', time '12:00'), ('saida', time '17:00')) as ponto(tipo, hora)
  where not exists (
    select from public.time_entries t
    where t.company_id = empresa_id and t.employee_id = funcionarios[e.n]
      and t.work_date = dia_util.data and t.entry_type = ponto.tipo
  );

  raise notice 'Dados fictícios disponíveis na empresa % (%).', empresa_nome, email_alvo;
end;
$carga$;

commit;
