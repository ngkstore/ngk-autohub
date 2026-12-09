-- T-008 (08/12/2026): duas tabelas derivadas para a aba Custos Shopee não depender de varrer custos_pedido
-- (7 mi de linhas) com o banco disputado pelos outros blocos da página.
--   custos_resumo_dia: soma por loja, dia (BRT) e categoria das linhas que somam no repasse + o repasse.
--     Cron: a cada hora refaz os últimos 45 dias; às 04h37 refaz tudo.
--   afiliado_fatura_conf: resultado da conferência 4 (fatura de afiliados) por loja e mês. Cron: a cada hora.

create table if not exists public.custos_resumo_dia (
  loja_id uuid not null,
  dia date not null,
  categoria text not null,
  valor numeric not null default 0,
  pedidos integer not null default 0,   -- só na categoria 'repasse': pedidos com detalhamento no dia
  primary key (loja_id, dia, categoria)
);
alter table public.custos_resumo_dia enable row level security;

create or replace function public.refresh_custos_resumo_dia(p_dias integer default 45)
returns integer
language plpgsql
security definer
as $function$
declare
  v_ini date := case when p_dias is null then date '2000-01-01' else (now() at time zone 'America/Sao_Paulo')::date - p_dias end;
  v_n integer;
begin
  delete from custos_resumo_dia where dia >= v_ini;
  insert into custos_resumo_dia (loja_id, dia, categoria, valor, pedidos)
  select c.loja_id, (c.data_pedido at time zone 'America/Sao_Paulo')::date, c.categoria,
         round(sum(c.valor), 2), count(*) filter (where c.categoria = 'repasse')
  from lojas l
  join custos_pedido c on c.loja_id = l.id
  where (c.soma or c.categoria = 'repasse')
    and c.data_pedido >= (v_ini::timestamp at time zone 'America/Sao_Paulo')
  group by 1, 2, 3;
  get diagnostics v_n = row_count;
  return v_n;
end
$function$;

-- Visão mensal lê o resumo diário (camada 1) e a carteira por índice (camada 2).
create or replace function public.custos_mensal(p_loja_ids uuid[] default null, p_inicio timestamptz default null, p_fim timestamptz default null)
returns json
language sql
stable
as $function$
  with lojas as (
    select id from lojas where p_loja_ids is null or id = any(p_loja_ids)
  ),
  ped as (
    select to_char(r.dia, 'YYYY-MM') as mes, r.categoria, round(sum(r.valor),2) as valor, sum(r.pedidos)::int as pedidos
    from lojas l
    join custos_resumo_dia r on r.loja_id = l.id
    where r.dia >= coalesce((p_inicio at time zone 'America/Sao_Paulo')::date, date '2000-01-01')
      and r.dia < coalesce((p_fim at time zone 'America/Sao_Paulo')::date, date '3000-01-01')
    group by 1, 2
  ),
  cart as (
    select to_char(t.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM') as mes, t.categoria, round(sum(t.valor),2) as valor, count(*) as qtd
    from lojas l
    join carteira_transacoes t on t.loja_id = l.id
    where t.criado_em >= coalesce(p_inicio, '-infinity'::timestamptz) and t.criado_em < coalesce(p_fim, 'infinity'::timestamptz)
    group by 1, 2
  )
  select json_build_object(
    'pedido', (select coalesce(json_agg(row_to_json(p) order by p.mes, p.categoria), '[]'::json) from ped p),
    'carteira', (select coalesce(json_agg(json_build_object('mes', c.mes, 'categoria', c.categoria, 'rotulo', rotulo_categoria_carteira(c.categoria), 'valor', c.valor, 'qtd', c.qtd) order by c.mes, c.categoria), '[]'::json) from cart c)
  );
$function$;

create table if not exists public.afiliado_fatura_conf (
  loja_id uuid not null,
  mes_validade text not null,
  despesa numeric, cobertura numeric,
  a_comissao numeric, a_total numeric, b_comissao numeric, b_total numeric, c_comissao numeric, c_total numeric,
  bate text,
  calculado_em timestamptz default now(),
  primary key (loja_id, mes_validade)
);
alter table public.afiliado_fatura_conf enable row level security;

create or replace function public.refresh_afiliado_fatura_conf()
returns integer
language plpgsql
security definer
as $function$
declare
  l record;
  v_n integer := 0;
begin
  for l in select distinct loja_id from afiliado_fatura loop
    delete from afiliado_fatura_conf where loja_id = l.loja_id;
    insert into afiliado_fatura_conf (loja_id, mes_validade, despesa, cobertura, a_comissao, a_total, b_comissao, b_total, c_comissao, c_total, bate, calculado_em)
    select l.loja_id, f.mes_validade, f.despesa, f.cobertura, f.a_comissao, f.a_total, f.b_comissao, f.b_total, f.c_comissao, f.c_total, f.bate, now()
    from conferencia_afiliado_fatura(l.loja_id) f;
    v_n := v_n + 1;
  end loop;
  return v_n;
end
$function$;

-- crons no banco (pg_cron); idempotente: remove e recria pelo nome
select cron.unschedule(jobid) from cron.job where jobname in ('rebuild-custos-dia', 'rebuild-custos-dia-total', 'rebuild-afiliado-fatura');
select cron.schedule('rebuild-custos-dia', '17 * * * *', $$set statement_timeout = '15min'; select refresh_custos_resumo_dia(45);$$);
select cron.schedule('rebuild-custos-dia-total', '37 4 * * *', $$set statement_timeout = '30min'; select refresh_custos_resumo_dia(null);$$);
select cron.schedule('rebuild-afiliado-fatura', '19 * * * *', $$set statement_timeout = '15min'; select refresh_afiliado_fatura_conf();$$);
