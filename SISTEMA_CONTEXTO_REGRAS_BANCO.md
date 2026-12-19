> **Nota de documentação:** Este arquivo contém contexto histórico. Para funcionalidades e configuração atuais, consulte o [README](README.md) e a implementação. A sincronização offline de pontos descrita no documento técnico não está garantida. As permissões administrativas seguem o modelo descrito em [RBAC](docs/rbac.md).

# Castello ERP & Ponto — Documentação Técnica, Regras e Dicionário de Dados

> **Versão do Documento:** 1.0.0  
> **Última Atualização:** Novembro de 2026  
> **Escopo:** Web (React + Vite), Mobile (React Native + Expo), Backend (Supabase Postgres + Vercel Functions)

---

## 1. Visão Geral e Contexto do Sistema

O **Castello ERP & Ponto** é uma solução completa de gestão operacional e financeira voltada para empresas do setor de construção civil, empreiteiras, reformas e prestação de serviços técnicos. O ecossistema unifica o controle de pessoal em campo via aplicativo móvel com um painel de administração corporativo para gestores e diretores.

### 1.1. Objetivos Centrais
- **Controle de Ponto e Jornada em Obra:** Registro de entradas, refeições e saídas com geolocalização, modo offline para locais sem cobertura de internet e validação de presença.
- **Gestão de Obras e Diário:** Acompanhamento de cronogramas, custos orçados vs. custos reais, avanço físico-financeiro (Autos de Medição), tarefas divididas por equipas e diário de obra com portal do cliente.
- **Segurança e Higiene no Trabalho (SST):** Registro e acompanhamento de acidentes de trabalho com severidade, suporte médico, perícia e ações corretivas.
- **Gestão de Frotas (Carrinhas/Veículos):** Controle de viaturas, quilometragem, vistorias periódicas, itens no veículo (ferramentas e equipamentos) e alertas de revisões (óleo, pneus, travões, inspeção periódica).
- **Armazém e Ferramentas:** Controle de inventário central com transferências e devoluções entre o depósito e viaturas.
- **Módulo Financeiro Integrado:** Fluxo de caixa com receitas e despesas vinculadas a obras, fornecedores e medições, incluindo parcelamentos e pagamentos parciais.
- **Portal Público do Cliente:** Compartilhamento seguro de status da obra e relatórios fotográficos sem necessidade de autenticação tradicional, usando códigos alfanuméricos seguros (`share_code`).

---

## 2. Arquitetura e Stack Tecnológico

```
┌────────────────────────────────────────────────────────┐
│                   Aplicações Cliente                   │
├────────────────────────────┬───────────────────────────┤
│    Castello Web (Admin)    │   Castello Mobile (Ponto) │
│    React 18 + Vite + TS    │   React Native + Expo TS  │
│    Tailwind CSS + Lucide   │   OutFit Typography       │
│    Cloudflare Turnstile    │   AsyncStorage (Offline)  │
└─────────────┬──────────────┴─────────────┬─────────────┘
              │                            │
              ▼                            ▼
┌────────────────────────────────────────────────────────┐
│                   Backend & Segurança                  │
├────────────────────────────────────────────────────────┤
│ • Supabase Postgres (Multi-tenant por company_id)      │
│ • Row Level Security (RLS) + Private Schemas           │
│ • Supabase Auth (Email/Senha, Google OAuth)            │
│ • Vercel Edge / Serverless Functions (Cloudinary, etc.)│
│ • Storage / Cloudinary (Upload de fotos e documentos)  │
└────────────────────────────────────────────────────────┘
```

### 2.1. Tecnologias Empregadas
- **Frontend Web:** React 18, Vite, TypeScript, Tailwind CSS, Lucide Icons, Zod (validação), Cloudflare Turnstile (proteção anti-bot).
- **Frontend Mobile:** React Native, Expo SDK, TypeScript, Outfit Fonts, NetInfo + AsyncStorage (para operação offline e fila de sincronização).
- **Backend & Banco de Dados:** Supabase Postgres com Row Level Security (RLS) mandatória, triggers de integridade, funções RPC (`SECURITY DEFINER`) e schema isolado `private`.
- **Armazenamento:** Supabase Storage e Cloudinary para mídias fotográficas comprimidas (evidências de tarefas, vistorias de carrinhas, acidentes e faturas).

---

## 3. Regras de Negócio e Políticas Operacionais

### 3.1. Isolamento Multi-tenant
- Toda tabela operacional possui a coluna mandatória `company_id uuid references public.companies(id)`.
- Usuários autenticados acessam **exclusivamente** os dados da empresa à qual seu perfil está vinculado.
- As funções auxiliares `private.current_company_id()` e `private.is_company_admin()` avaliam o token JWT (`auth.uid()`) em tempo de execução para garantir o isolamento estrito via RLS.

### 3.2. Perfis e Hierarquia de Acesso
1. **Patrão (`role = 'patrao'`):**
   - Acesso total ao painel administrativo (obras, finanças, configurações, funcionários, frotas, medições e auditorias).
   - Gerencia frotas, aprova pontos, homologa tarefas concluídas e visualiza rentabilidade.
2. **Funcionário (`role = 'funcionario'`):**
   - Utiliza primariamente o aplicativo móvel.
   - Autentica-se pelo email corporativo ou PIN numérico de 6 dígitos (`access_code`).
   - Registra pontos diários (entrada, almoço, saída), informa ausências justificadas, reporta danos em viaturas e marca tarefas como concluídas com fotos de comprovação.
   - **Regra de Imutabilidade do PIN:** O campo `access_code` é imutável após a criação e não pode ser sobrescrito pelo funcionário ou em updates acidentais (protegido pelo trigger `guard_profile_sensitive_columns`).

### 3.3. Ciclo de Registro de Ponto Laboral
- **Tipos de Registro:** `entrada`, `almoco`, `saida`.
- **Estados:** `pendente` (aguardando revisão/aprovado automático), `aprovado`, `rejeitado`.
- **Operação Offline:** Em caso de perda de sinal 4G/WiFi no canteiro, os registros são armazenados localmente no dispositivo (AsyncStorage) com timestamp UTC original e geolocalização capturada, sendo transmitidos em lote assim que a conectividade for restabelecida.
- **Relatório de Ausências:** Caso o funcionário falte, pode submeter uma justificativa (`absence_justifications`) com atestado médico fotográfico, com status `pendente`, `aprovada` ou `rejeitada`.

### 3.4. Tarefas e Fluxo de Validação em Obra
As tarefas (`site_tasks`) seguem um fluxo de conferência em duas etapas:
1. `pendente`: Atribuída a uma equipa ou colaborador.
2. `concluida_funcionario`: Colaborador finalizou o serviço e anexou fotos do resultado (`completion_photos`).
3. `confirmada_chefe`: Encarregado ou Patrão homologa o serviço no painel web, validando a medição e os padrões de qualidade.

### 3.5. Autos de Medição e Financeiro
- Uma medição (`site_measurements`) quantifica os trabalhos executados em um período (`period_start` a `period_end`).
- Campos de retenção contratual (`retention_pct` e `retention_value`) são deduzidos do valor medido.
- A aprovação de uma medição pode gerar automaticamente transações financeiras (`financial_transactions`) do tipo `receita` com vínculo direto (`measurement_id`).
- Parcelamentos geram registros com `installments` detalhados, permitindo liquidação parcial (`status = 'parcial'`) ou total (`status = 'pago'`).

### 3.6. Gestão de Frotas e Carrinhas
- A quilometragem da viatura (`current_km`) é estritamente crescente. Qualquer vistoria ou relatório que registre quilometragem inferior à atual é rejeitado.
- Avisos automáticos de manutenção:
  - Mudança de óleo a cada 15.000 km (`next_oil_change_km`).
  - Substituição de pneus a cada 40.000 km (`next_tire_change_km`).
  - Travões/Freios a cada 30.000 km (`next_brake_inspection_km`).
  - Inspeção Periódica Obrigatória (IPO) baseada em data de validade (`next_inspection_date`).
- Toda anomalia reportada pelo motorista (`vehicle_reports`) gera pendência na carrinha (`status = 'manutencao'`).

### 3.7. Cadastro e Onboarding do Administrador
- **Proteção Anti-Bot:** Verificação obrigatória via Cloudflare Turnstile no envio do formulário de criação de conta.
- **Confirmação de E-mail:** Bloqueio de acesso prévio; envio de código OTP ou link de ativação antes da liberação do cadastro da empresa.
- **Formulário Multistep (Onboarding):** Coleta de dados mercadológicos (`industry`, `years_active`, `team_size`, `active_sites_count`, `primary_goal`).
- **Conformidade Legal:** Aceite explícito dos Termos de Uso e Política de Privacidade armazenados com timestamp de auditoria (`terms_accepted_at`, `privacy_accepted_at`). O acesso ao dashboard é restrito até a conclusão deste fluxo (`onboarding_completed = true`).

---

## 4. Dicionário de Dados e Estrutura de Tabelas

Abaixo estão descritas todas as tabelas presentes no banco de dados do Castello ERP:

### 4.1. `public.companies`
Armazena a entidade jurídica da empresa cliente (inquilino/tenant).
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador único da empresa.
- `name` (text, not null): Razão social ou nome fantasia.
- `tax_id` (text, unique): NIF / CNPJ da empresa.
- `phone` (text): Telefone de contato.
- `email` (text): E-mail institucional.
- `address` (text): Endereço da sede.
- `logo_url` (text): Link para o logotipo da empresa no armazenamento.
- `theme_color` (text, default `'#F25C05'`): Cor primária de personalização do tema.
- `theme_mode` (text, default `'dark'`): Preferência visual (`'dark'` ou `'light'`).
- `industry` (text): Ramo de atuação (Construção, Reformas, Eletricidade, etc.).
- `years_active` (text): Tempo de mercado da empresa.
- `team_size` (text): Faixa de quantidade de colaboradores.
- `active_sites_count` (text): Faixa de obras simultâneas ativas.
- `primary_goal` (text): Meta prioritária informada no onboarding.
- `terms_accepted` (boolean, default false): Indicador de aceite dos termos de serviço.
- `terms_accepted_at` (timestamptz): Data e hora do aceite dos termos.
- `privacy_accepted` (boolean, default false): Indicador de aceite da política de privacidade.
- `privacy_accepted_at` (timestamptz): Data e hora do aceite de privacidade.
- `onboarding_completed` (boolean, default false): Flag que autoriza o acesso ao dashboard.
- `onboarding_completed_at` (timestamptz): Conclusão do formulário multistep.
- `created_at` (timestamptz, default `now()`): Data de criação.

---

### 4.2. `public.profiles`
Registra funcionários, encarregados e administradores da empresa.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador do colaborador.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa vinculada.
- `auth_user_id` (uuid, FK -> `auth.users.id`): Vínculo com usuário de autenticação Supabase.
- `full_name` (text, not null): Nome completo do trabalhador.
- `email` (text): E-mail pessoal ou corporativo.
- `phone` (text): Contato telefônico.
- `tax_id` (text): NIF / CPF do funcionário.
- `access_code` (text, not null): Código PIN numérico de 6 dígitos para login rápido no mobile.
- `role` (text, default `'funcionario'`, check: `'patrao'`, `'funcionario'`): Papel de permissão.
- `job_title` (text): Cargo / Função (ex: Pedreiro, Eletricista, Encarregado).
- `hourly_rate` (numeric(10,2), default 0): Custo hora/trabalho base.
- `monthly_target_hours` (numeric(6,2), default 160): Meta mensal de horas de trabalho.
- `admission_date` (date): Data de admissão na empresa.
- `is_active` (boolean, default true): Status de ativação contratual.
- `created_at` (timestamptz, default `now()`): Data de inclusão.

---

### 4.3. `public.construction_sites`
Obras e locais de prestação de serviços.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador da obra.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa proprietária da obra.
- `name` (text, not null): Nome ou código descritivo da obra.
- `share_code` (text, unique, default `gen_random_uuid()`): Token alfanumérico para acesso público pelo cliente.
- `address` (text): Localização / Endereço completo do canteiro.
- `manager_id` (uuid, FK -> `profiles.id`): Responsável técnico / encarregado da obra.
- `status` (text, default `'ativa'`, check: `'ativa'`, `'pausada'`, `'concluida'`): Situação da obra.
- `budget` (numeric(12,2), default 0): Orçamento geral.
- `contracted_value` (numeric(12,2), default 0): Valor fechado em contrato com o cliente.
- `cost_budget` (numeric(12,2), default 0): Orçamento teto previsto para despesas.
- `additional_forecast_cost` (numeric(12,2), default 0): Provisão de custos imprevistos/adicionais.
- `client_name` (text): Nome do contratante/cliente.
- `client_phone` (text): Telefone do cliente.
- `client_email` (text): E-mail de contato do cliente.
- `start_date` (date): Data de início dos trabalhos.
- `expected_end_date` (date): Previsão de entrega da obra.
- `created_at` (timestamptz, default `now()`): Registro no sistema.

---

### 4.4. `public.time_entries`
Registros individuais de marcação de ponto.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador do ponto.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa contratante.
- `employee_id` (uuid, FK -> `profiles.id`, not null): Colaborador que registrou o ponto.
- `site_id` (uuid, FK -> `construction_sites.id`): Obra onde o ponto foi batido.
- `entry_type` (text, not null, check: `'entrada'`, `'almoco'`, `'saida'`): Tipo da batida.
- `status` (text, default `'pendente'`, check: `'pendente'`, `'aprovado'`, `'rejeitado'`): Estado de validação.
- `work_date` (date, not null, default `current_date`): Data da jornada de trabalho.
- `recorded_at` (timestamptz, not null, default `now()`): Timestamp exato do registro.
- `validation_notes` (text): Observações ou motivos de retificação pelo gestor.
- `latitude` (numeric(10,8)): Coordenada geográfica de latitude.
- `longitude` (numeric(11,8)): Coordenada geográfica de longitude.
- `created_at` (timestamptz, default `now()`): Data de gravação no banco.

---

### 4.5. `public.site_tasks`
Tarefas operacionais e serviços a serem executados nas obras.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador da tarefa.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa responsável.
- `site_id` (uuid, FK -> `construction_sites.id`, not null): Obra vinculada.
- `assigned_team_id` (uuid, FK -> `teams.id`): Equipa destacada para a tarefa.
- `title` (text, not null): Título do serviço.
- `description` (text): Escopo e detalhes técnicos.
- `status` (text, default `'pendente'`, check: `'pendente'`, `'concluida_funcionario'`, `'confirmada_chefe'`): Situação de aprovação.
- `execution_status` (text, default `'nao_iniciada'`, check: `'nao_iniciada'`, `'em_andamento'`, `'concluida'`, `'bloqueada'`): Andamento prático.
- `priority` (text, default `'media'`, check: `'baixa'`, `'media'`, `'alta'`, `'urgente'`): Nível de criticidade.
- `progress` (integer, default 0, check: 0 a 100): Percentual de conclusão da tarefa.
- `planned_hours` (numeric(8,2), default 0): Horas homem estimadas.
- `actual_hours` (numeric(8,2), default 0): Horas homem gastas no serviço.
- `service_quantity` (numeric(12,2)): Quantitativo a realizar (ex: 150).
- `service_unit` (text): Unidade de medição (ex: m², ml, un, kg).
- `before_photos` (jsonb, default `'[]'`): Galeria de fotos do início do serviço.
- `completion_photos` (jsonb, default `'[]'`): Galeria de fotos da conclusão.
- `show_to_client` (boolean, default true): Visibilidade no portal público do cliente.
- `start_date` (date): Data planejada de início.
- `due_date` (date): Prazo limite de entrega.
- `created_at` (timestamptz, default `now()`): Criação da tarefa.

---

### 4.6. `public.site_measurements`
Autos de medição física e financeira de obras.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador do auto de medição.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `site_id` (uuid, FK -> `construction_sites.id`, not null): Obra referente.
- `measurement_number` (text, not null): Numeração ou código sequencial (ex: "MED-01/2026").
- `kind` (text, default `'auto_medicao'`, check: `'auto_medicao'`, `'trabalho_a_mais'`, `'revisao_preco'`): Natureza da medição.
- `period_start` (date, not null): Início do período avaliado.
- `period_end` (date, not null): Fim do período avaliado.
- `measured_value` (numeric(12,2), not null, default 0): Valor bruto medido.
- `approved_value` (numeric(12,2), not null, default 0): Valor aprovado pela fiscalização/cliente.
- `invoiced_value` (numeric(12,2), not null, default 0): Valor efetivamente faturado.
- `received_value` (numeric(12,2), not null, default 0): Valor já liquidado/recebido.
- `retention_pct` (numeric(5,2), default 0): Percentual de garantia/caução retido.
- `retention_value` (numeric(12,2), default 0): Montante financeiro retido.
- `status` (text, default `'rascunho'`, check: `'rascunho'`, `'enviada'`, `'aprovada_parcial'`, `'aprovada'`, `'faturada'`, `'paga'`, `'rejeitada'`): Estado legal do auto.
- `notes` (text): Justificativas e ressalvas do auto.
- `attachments` (jsonb, default `'[]'`): Documentos e laudos técnicos anexos.
- `created_at` (timestamptz, default `now()`): Data de elaboração.

---

### 4.7. `public.site_daily_logs`
Livro e diário de ocorrências diárias na obra.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador do registro diário.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa gestora.
- `site_id` (uuid, FK -> `construction_sites.id`, not null): Obra.
- `log_date` (date, not null, default `current_date`): Dia do registro.
- `summary` (text, not null): Resumo do dia e atividades executadas.
- `weather` (text): Condições climáticas (ex: Ensolarado, Chuva fraca, Tempestade).
- `workers_count` (integer, default 0): Efetivo total de pessoal no dia.
- `notes` (text): Ocorrências extras, visitas técnicas e inspeções.
- `photos` (jsonb, default `'[]'`): Fotos do diário visíveis ao cliente.
- `created_at` (timestamptz, default `now()`): Data do lançamento.

---

### 4.8. `public.site_work_sessions`
Turnos e sessões de trabalho alocadas por equipa em obra.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador da sessão de trabalho.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `site_id` (uuid, FK -> `construction_sites.id`, not null): Obra.
- `team_id` (uuid, FK -> `teams.id`, not null): Equipa que operou na sessão.
- `work_date` (date, not null, default `current_date`): Dia de trabalho.
- `workers_count` (integer, not null, default 1): Número de trabalhadores presentes.
- `hours_worked` (numeric(6,2), not null, default 8): Horas corridas da jornada.
- `man_hours` (numeric(8,2), not null): Total de homens-hora computados (`workers_count * hours_worked`).
- `member_ids_snapshot` (jsonb, default `'[]'`): Lista de IDs dos colaboradores presentes.
- `notes` (text): Observações da jornada.
- `created_at` (timestamptz, default `now()`): Criação do registro.

---

### 4.9. `public.site_accidents`
Módulo de Segurança e Saúde no Trabalho (SST) - Registro de Incidentes.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador da ocorrência.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `site_id` (uuid, FK -> `construction_sites.id`, not null): Obra do ocorrido.
- `victim_name` (text, not null): Nome do colaborador ou terceiro acidentado.
- `victim_role` (text): Função da vítima.
- `accident_date` (timestamptz, not null, default `now()`): Data e hora exata do acidente.
- `accident_type` (text, not null): Tipologia (Queda em altura, Corte, Choque elétrico, etc.).
- `severity` (text, not null, default `'leve'`, check: `'leve'`, `'moderado'`, `'grave'`, `'critico'`): Nível de gravidade.
- `description` (text, not null): Descrição detalhada da dinâmica do acidente.
- `first_aid_provided` (boolean, default false): Se recebeu primeiros socorros no local.
- `hospital_referral` (boolean, default false): Se houve encaminhamento hospitalar / urgência.
- `lost_work_days` (integer, default 0): Dias de afastamento ou baixa médica.
- `corrective_measures` (text): Ações imediatas e preventivas adotadas.
- `status` (text, default `'em_investigacao'`, check: `'em_investigacao'`, `'concluido'`, `'arquivado'`): Estado do inquérito.
- `photos` (jsonb, default `'[]'`): Evidências fotográficas da área do incidente.
- `created_at` (timestamptz, default `now()`): Data do registro.

---

### 4.10. `public.site_documents`
Repositório de arquivos, alvarás, projetos e contratos vinculados às obras.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador do documento.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `site_id` (uuid, FK -> `construction_sites.id`, not null): Obra referenciada.
- `name` (text, not null): Nome descritivo do documento.
- `doc_type` (text, not null): Tipo (Planta, Licença, Contrato, Fatura, Relatório).
- `file_url` (text, not null): URL do arquivo.
- `status` (text, default `'ativo'`, check: `'ativo'`, `'arquivado'`): Estado do documento.
- `created_at` (timestamptz, default `now()`): Inserção no sistema.

---

### 4.11. `public.teams`
Equipas e brigadas de trabalho operacional.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador da equipa.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `name` (text, not null): Nome da equipa (ex: "Equipa Alfa - Estruturas").
- `leader_id` (uuid, FK -> `profiles.id`): Responsável / Encarregado da equipa.
- `member_ids` (jsonb, default `'[]'`): Lista de IDs dos colaboradores membros.
- `specialties` (jsonb, default `'[]'`): Especialidades técnicas da equipa (ex: Alvenaria, Pintura).
- `current_site_id` (uuid, FK -> `construction_sites.id`): Obra atual onde a equipa está mobilizada.
- `allocation_history` (jsonb, default `'[]'`): Histórico cronológico de alocações em obras.
- `activity_log` (jsonb, default `'[]'`): Log de alterações de liderança e composição.
- `is_archived` (boolean, default false): Flag de arquivamento lógico da equipa.
- `created_at` (timestamptz, default `now()`): Cadastro da equipa.

---

### 4.12. `public.vehicles`
Frota de carrinhas, carrinhas de caixa aberta e viaturas de apoio.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador da viatura.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa proprietária.
- `license_plate` (text, not null): Matrícula / Placa do veículo.
- `brand` (text, not null): Marca (ex: Renault, Mercedes, Ford).
- `model` (text, not null): Modelo (ex: Master, Sprinter, Transit).
- `year` (integer): Ano de fabrico.
- `vehicle_type` (text, default `'carrinha'`, check: `'carrinha'`, `'ligeiro'`, `'pesado'`, `'outro'`): Categoria da viatura.
- `current_km` (integer, default 0): Quilometragem atualizada do hodômetro.
- `status` (text, default `'ativo'`, check: `'ativo'`, `'manutencao'`, `'inativo'`): Condição de uso.
- `next_inspection_date` (date): Data limite da próxima Inspeção Periódica Obrigatória.
- `next_maintenance_km` (integer): Meta da próxima revisão geral em quilômetros.
- `last_oil_change_km` (integer, default 0): Km em que foi feita a última troca de óleo.
- `next_oil_change_km` (integer, default 0): Próxima troca de óleo estimada.
- `last_tire_change_km` (integer, default 0): Km da última troca de pneus.
- `next_tire_change_km` (integer, default 0): Próxima troca de pneus estimada.
- `last_brake_inspection_km` (integer, default 0): Km da última revisão de travões.
- `next_brake_inspection_km` (integer, default 0): Próxima revisão de travões estimada.
- `created_at` (timestamptz, default `now()`): Criação da viatura.

---

### 4.13. `public.vehicle_reports`
Relatórios de vistorias, avarias e anomalias reportadas pelos motoristas.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador do relatório.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `vehicle_id` (uuid, FK -> `vehicles.id`, not null): Carrinha avaliada.
- `employee_id` (uuid, FK -> `profiles.id`, not null): Motorista/funcionário declarante.
- `report_type` (text, not null, check: `'vistoria'`, `'anomalia'`, `'manutencao'`): Finalidade.
- `current_km` (integer, not null): Quilometragem verificada no momento da vistoria.
- `description` (text, not null): Descrição dos danos, ruídos ou estado do veículo.
- `photos` (jsonb, default `'[]'`): Galeria de fotos da avaria ou estado da viatura.
- `created_at` (timestamptz, default `now()`): Data de envio do relatório.

---

### 4.14. `public.vehicle_weekly_assignments`
Escala semanal de alocação de motoristas por carrinha.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador da atribuição.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `vehicle_id` (uuid, FK -> `vehicles.id`, not null): Viatura.
- `employee_id` (uuid, FK -> `profiles.id`, not null): Motorista designado.
- `day_of_week` (integer, not null, check: 0 a 6): Dia da semana (0 = Domingo, 1 = Segunda, etc.).
- `week_start` (date, not null): Segunda-feira referente à semana de escala.
- `created_at` (timestamptz, default `now()`): Criação do agendamento.

---

### 4.15. `public.vehicle_inventory_items`
Ferramentas e consumíveis sob custódia dentro da carrinha.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador do item na viatura.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `vehicle_id` (uuid, FK -> `vehicles.id`, not null): Carrinha receptora.
- `item_name` (text, not null): Nome da ferramenta / equipamento.
- `quantity` (integer, not null, default 1): Quantidade presente no veículo.
- `condition` (text, default `'bom'`, check: `'bom'`, `'regular'`, `'danificado'`): Estado de conservação.
- `serial_number` (text): Número de série para rastreamento individual.
- `created_at` (timestamptz, default `now()`): Atribuição.

---

### 4.16. `public.vehicle_maintenance_records`
Histórico de intervenções mecânicas e manutenções efetuadas nas viaturas.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador do serviço mecânico.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `vehicle_id` (uuid, FK -> `vehicles.id`, not null): Carrinha assistida.
- `item_type` (text, not null): Componente assistido (Óleo, Pneus, Travões, Embraiagem, IPO).
- `description` (text, not null): Detalhamento do serviço realizado.
- `performed_km` (integer, not null): Km do odômetro no ato da intervenção.
- `cost` (numeric(10,2), default 0): Custo total do reparo/peças.
- `service_provider` (text): Oficina ou fornecedor que executou o reparo.
- `performed_date` (date, not null, default `current_date`): Data da manutenção.
- `created_at` (timestamptz, default `now()`): Inclusão da ficha de manutenção.

---

### 4.17. `public.inventory_items`
Inventário central e armazém de ferramentas e materiais da empresa.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador do item.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `name` (text, not null): Descrição do material ou ferramenta.
- `category` (text, not null): Categoria (Eletroportáteis, EPI, Consumíveis, Andaimes).
- `serial_number` (text): Número de série ou patrimônio.
- `total_quantity` (integer, not null, default 1): Quantidade total em patrimônio.
- `allocated_quantity` (integer, not null, default 0): Quantidade alocada em viaturas/obras.
- `available_quantity` (integer, not null, default 1): Saldo disponível no armazém central.
- `condition` (text, default `'bom'`, check: `'bom'`, `'regular'`, `'danificado'`, `'em_reparo'`): Conservação.
- `unit_price` (numeric(10,2), default 0): Custo unitário de aquisição.
- `supplier` (text): Fornecedor habitual.
- `location` (text): Prateleira / Galpão / Posição física no armazém.
- `created_at` (timestamptz, default `now()`): Cadastro do material.

---

### 4.18. `public.inventory_movements`
Histórico de movimentações de estoque (carregamento e devolução de carrinhas).
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador da movimentação.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `item_id` (uuid, FK -> `inventory_items.id`, not null): Item movimentado.
- `vehicle_id` (uuid, FK -> `vehicles.id`, not null): Viatura envolvida.
- `employee_id` (uuid, FK -> `profiles.id`, not null): Responsável pela carga/descarga.
- `movement_type` (text, not null, check: `'carregar'`, `'devolver'`): Sentido da movimentação.
- `quantity` (integer, not null, default 1): Volume transferido.
- `notes` (text): Justificativas e anotações.
- `created_at` (timestamptz, default `now()`): Momento da operação.

---

### 4.19. `public.financial_transactions`
Controle de tesouraria, contas a pagar e receber (Fluxo de Caixa).
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador da transação.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `site_id` (uuid, FK -> `construction_sites.id`): Obra associada (se houver).
- `measurement_id` (uuid, FK -> `site_measurements.id`): Vínculo com auto de medição gerador da receita.
- `type` (text, not null, check: `'receita'`, `'despesa'`): Tipo de movimentação financeira.
- `category` (text, not null): Grupo contábil (Mão de Obra, Materiais, Subempreiteiros, Combustível, Outros).
- `subcategory` (text): Detalhamento específico da despesa/receita.
- `description` (text, not null): Histórico da operação.
- `amount` (numeric(12,2), not null): Valor nominal da obrigação.
- `paid_amount` (numeric(12,2), default 0): Montante financeiro efetivamente liquidado até o momento.
- `status` (text, default `'pendente'`, check: `'pendente'`, `'parcial'`, `'pago'`, `'cancelado'`): Estado de liquidação.
- `due_date` (date, not null): Data limite de vencimento.
- `payment_date` (date): Data de efetivação do pagamento.
- `payment_method` (text): Forma de pagamento (Transferência bancária, MB Way, Cheque, Dinheiro).
- `installments` (jsonb, default `'[]'`): Detalhamento de parcelas (número, vencimento, valor, status).
- `source_module` (text, default `'manual'`): Módulo de origem (`'manual'`, `'medicoes'`, `'combustivel'`, etc.).
- `receipt_url` (text): Comprovante fiscal ou fatura anexada.
- `created_at` (timestamptz, default `now()`): Data de emissão.

---

### 4.20. `public.absence_justifications`
Registro e despacho de justificativas de falta dos funcionários.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador da justificativa.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `employee_id` (uuid, FK -> `profiles.id`, not null): Funcionário ausente.
- `date` (date, not null): Dia da ausência.
- `reason` (text, not null): Motivo declarado (Baixa médica, Luto, Força maior, etc.).
- `status` (text, default `'pendente'`, check: `'pendente'`, `'aprovada'`, `'rejeitada'`): Despacho da gerência.
- `photos` (jsonb, default `'[]'`): Fotos do atestado médico ou justificativo oficial.
- `created_at` (timestamptz, default `now()`): Data de submissão.

---

### 4.21. `public.calendar_events`
Planejador central de atividades, marcos de obras e entregas.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador do evento.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `site_id` (uuid, FK -> `construction_sites.id`): Obra relacionada.
- `title` (text, not null): Título do evento ou marco.
- `description` (text): Detalhamento do evento.
- `event_date` (date, not null): Data do agendamento.
- `start_time` (time): Horário de início.
- `end_time` (time): Horário de término.
- `category` (text, default `'geral'`): Categoria (Vistoria, Concretagem, Entrega de Material, Reunião).
- `priority` (text, default `'media'`, check: `'baixa'`, `'media'`, `'alta'`): Grau de urgência.
- `status` (text, default `'agendado'`, check: `'agendado'`, `'em_andamento'`, `'concluido'`, `'cancelado'`): Situação.
- `dependencies` (jsonb, default `'[]'`): Vínculos com outros eventos ou tarefas precedentes.
- `created_at` (timestamptz, default `now()`): Data de agendamento.

---

### 4.22. `public.company_notifications`
Mural de notificações internas e sincronização de configurações corporativas.
- `id` (uuid, PK, default `gen_random_uuid()`): Identificador da notificação.
- `company_id` (uuid, FK -> `companies.id`, not null): Empresa.
- `title` (text, not null): Título do aviso.
- `message` (text, not null): Corpo da mensagem.
- `notification_type` (text, default `'info'`): Tipo (`'info'`, `'alerta'`, `'urgente'`, `'sistema'`).
- `target_role` (text, default `'todos'`, check: `'todos'`, `'patrao'`, `'funcionario'`): Destinatários autorizados.
- `is_read` (boolean, default false): Marcador de leitura.
- `created_at` (timestamptz, default `now()`): Data de envio.

---

## 5. Segurança, Funções RPC, Triggers e Políticas RLS

O sistema implementa uma camada rigorosa de proteção em nível de banco de dados (Database Hardening).

### 5.1. Schema `private` e Helpers de Contexto
As funções essenciais para RLS residem em um schema protegido (`private`), sem permissão de execução direta por roles anônimas ou não autenticadas:
- `private.current_company_id()`: Retorna o `company_id` associado ao usuário que fez a requisição (`auth.uid()`), consultando a tabela `profiles`. Possui cache dinâmico de sessão e execução segura com `SECURITY DEFINER`.
- `private.is_company_admin()`: Retorna `true` se o usuário autenticado tiver papel `'patrao'`.

### 5.2. Triggers de Proteção de Integridade
- **`private.guard_profile_sensitive_columns()`**: Trigger executado em `BEFORE UPDATE ON public.profiles`. Impede que funcionários alterem seu próprio `role`, `company_id`, ou sobrescrevam o `access_code` (PIN).
- **`private.prevent_vehicle_km_downgrade()`**: Impede que a quilometragem de um veículo sofra redução em relação à marcação anterior.

### 5.3. Funções RPC (`SECURITY DEFINER`)
- **`public.complete_company_signup(...)`**: Executa de forma atômica o cadastro da nova empresa e a associação imediata do perfil do administrador como `'patrao'`, bypassando o ciclo de corrida de RLS na criação de novas contas.
- **`public.claim_employee_auth(...)`**: Permite a um colaborador existente vincular sua conta de autenticação (OAuth/Email) ao seu cadastro de funcionário previamente preenchido pela gerência, mantendo o PIN original intacto.
- **`public.get_public_site_by_share_code(p_share_code text)`**: Retorna com segurança os dados públicos da obra, tarefas aprovadas e fotos do diário para exibição no Portal do Cliente, sem expor dados internos de custos, margens de lucro ou salários de funcionários.

---

## 6. Fluxos Críticos do Sistema

### 6.1. Cadastro, Confirmação e Onboarding
1. **Página de Registro:** O usuário insere nome, e-mail, senha, telefone com DDI internacional e NIF/CNPJ. O widget do Cloudflare Turnstile valida a ausência de bots.
2. **Envio e Verificação:** Uma conta de autenticação é criada. O sistema exige a confirmação de e-mail através de link ou código OTP de 6 dígitos.
3. **Guard de Onboarding:** Ao acessar a área restrita, caso `onboarding_completed` seja `false`, o usuário é forçosamente direcionado ao Assistente Multistep (5 etapas: Área de Atuação, Tempo de Mercado, Tamanho da Equipa, Obras em Andamento e Objetivo Principal).
4. **Termos e Privacidade:** No último passo do assistente, o gestor deve marcar o consentimento dos Termos de Uso e da Política de Privacidade. O banco armazena o estado e o timestamp exato (`terms_accepted_at`, `privacy_accepted_at`). Ao finalizar, o acesso ao painel é liberado.

### 6.2. Marcação de Ponto e Sincronização Offline (Mobile)
1. O trabalhador abre o app Castello Ponto e informa seu PIN de 6 dígitos ou biometria.
2. Seleciona a obra em que está alocado e bate o ponto (`entrada`, `almoco` ou `saida`).
3. O aplicativo consulta a conectividade via `@react-native-community/netinfo`:
   - **Com Internet:** O registro é enviado diretamente à API do Supabase e gravado na tabela `time_entries`.
   - **Sem Internet (Offline):** O registro é salvo no `AsyncStorage` com status `pendente` e carimbo UTC inalterável. Um listener em segundo plano monitora o retorno da rede e despacha a fila automaticamente, notificando o colaborador do sucesso do sincronismo.

### 6.3. Portal do Cliente
1. Cada obra possui um `share_code` único e indecifrável (UUID ou hash criptográfico).
2. O cliente contratante acessa o link público `https://app.castelloerp.com/obra/publica/:shareCode`.
3. A página consulta a RPC `get_public_site_by_share_code`, que filtra apenas tarefas com `show_to_client = true` e status `confirmada_chefe`, além das fotos do diário diário da obra (`site_daily_logs`). Informações de custos de subempreiteiros, salários e faturamento interno permanecem completamente ocultas.

---

*Fim da Documentação.*
