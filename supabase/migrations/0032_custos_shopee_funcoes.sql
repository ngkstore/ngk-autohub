-- Filtros de data escritos como col >= coalesce(p_inicio, '-infinity'): função SQL não-inline é planejada de forma
-- genérica e com "(p is null or col >= p)" o índice não usa o intervalo (conferido com EXPLAIN em 08/12/2026).
-- T-008 (08/12/2026): funções da aba Custos Shopee reescritas para usar os índices cobertos da 0031
-- e não varrer tabelas inteiras; relatório novo "Pedidos com repasse negativo".

-- 1) Conferência 1 (pedido fecha com o repasse): filtra pelo campo no índice (loja, campo, data).
create or replace function public.conferencia_pedido_fecha(p_loja_ids uuid[] default null, p_inicio timestamptz default null, p_fim timestamptz default null, p_limite integer default 50)
returns json
language sql
stable
as $function$
  with lojas as (
    select id from lojas where p_loja_ids is null or id = any(p_loja_ids)
  ),
  r as (
    select c.loja_id, c.order_sn, c.valor as residual, c.data_pedido
    from lojas l
    join custos_pedido c on c.loja_id = l.id and c.campo = 'residual'
    where c.data_pedido >= coalesce(p_inicio, '-infinity'::timestamptz) and c.data_pedido < coalesce(p_fim, 'infinity'::timestamptz)
  ),
  dif as (
    select r.*, exists (
      select 1 from custos_pedido m
      where m.loja_id = r.loja_id and m.order_sn = r.order_sn and m.campo in ('devolucao_vendedor','ajuste_total') and m.valor <> 0
    ) as em_ajuste
    from r where abs(r.residual) > 0.01
  ),
  desconhecidos as (
    select c.rotulo, count(*) as qtd, round(sum(c.valor),2) as total
    from lojas l
    join custos_pedido c on c.loja_id = l.id and c.categoria = 'serv_outros'
    where c.data_pedido >= coalesce(p_inicio, '-infinity'::timestamptz) and c.data_pedido < coalesce(p_fim, 'infinity'::timestamptz)
    group by c.rotulo
  )
  select json_build_object(
    'total', (select count(*) from r),
    'ok', (select count(*) from r where abs(residual) <= 0.01),
    'em_ajuste', (select count(*) from dif where em_ajuste),
    'diferenca', (select count(*) from dif where not em_ajuste),
    'diferenca_valor', (select coalesce(round(sum(abs(residual)),2),0) from dif where not em_ajuste),
    'exemplos', (select coalesce(json_agg(json_build_object('order_sn', order_sn, 'residual', residual, 'data', data_pedido) order by abs(residual) desc), '[]'::json)
                 from (select * from dif where not em_ajuste order by abs(residual) desc limit p_limite) x),
    'campos_desconhecidos', (select coalesce(json_agg(row_to_json(d)), '[]'::json) from desconhecidos d)
  );
$function$;

-- 2) Conferência 2 (pedido × carteira): a carteira só dos pedidos do período (antes agregava a carteira inteira).
create or replace function public.conferencia_pedido_carteira(p_loja_ids uuid[] default null, p_inicio timestamptz default null, p_fim timestamptz default null, p_limite integer default 50)
returns json
language sql
stable
as $function$
  with lojas as (
    select id from lojas where p_loja_ids is null or id = any(p_loja_ids)
  ),
  rep as (
    select c.loja_id, c.order_sn, c.valor as repasse, c.data_pedido
    from lojas l
    join custos_pedido c on c.loja_id = l.id and c.campo = 'repasse'
    where c.data_pedido >= coalesce(p_inicio, '-infinity'::timestamptz) and c.data_pedido < coalesce(p_fim, 'infinity'::timestamptz)
  ),
  cart as (
    select t.loja_id, t.order_sn,
      coalesce(sum(t.valor) filter (where t.tipo = 'ESCROW_VERIFIED_ADD'), 0) as renda,
      coalesce(sum(t.valor) filter (where t.tipo in ('ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED','ESCROW_VERIFIED_MINUS')), 0) as ajustes,
      bool_or(t.tipo like 'FAST_ESCROW%') as acelera
    from rep r
    join carteira_transacoes t on t.loja_id = r.loja_id and t.order_sn = r.order_sn
    group by t.loja_id, t.order_sn
  ),
  j as (
    select r.*, c.renda, c.ajustes, coalesce(c.acelera, false) as acelera,
           case when c.order_sn is null then 'sem_repasse' when abs(c.renda - r.repasse) <= 0.01 then 'ok'
                when abs(c.renda + c.ajustes - r.repasse) <= 0.01 then 'ok_com_ajuste' else 'diferenca' end as situacao
    from rep r left join cart c on c.loja_id = r.loja_id and c.order_sn = r.order_sn
  )
  select json_build_object(
    'total', (select count(*) from j),
    'ok', (select count(*) from j where situacao = 'ok'),
    'ok_com_ajuste', (select count(*) from j where situacao = 'ok_com_ajuste'),
    'sem_repasse', (select count(*) from j where situacao = 'sem_repasse'),
    'diferenca', (select count(*) from j where situacao = 'diferenca'),
    'exemplos', (select coalesce(json_agg(json_build_object('order_sn', order_sn, 'repasse', repasse, 'carteira', renda, 'ajustes', ajustes, 'acelera', acelera, 'data', data_pedido)), '[]'::json)
                 from (select * from j where situacao = 'diferenca' order by abs(renda - repasse) desc limit p_limite) x)
  );
$function$;

-- 3) Conferência 5 (taxa de serviço de afiliado ≈ 12–15 % da comissão): índice (loja, categoria, data) coberto.
create or replace function public.conferencia_afiliado_taxa(p_loja_ids uuid[] default null, p_inicio timestamptz default null, p_fim timestamptz default null, p_limite integer default 50)
returns json
language sql
stable
as $function$
  with lojas as (
    select id from lojas where p_loja_ids is null or id = any(p_loja_ids)
  ),
  linhas as (
    select c.loja_id, c.order_sn, c.data_pedido, c.categoria, c.valor
    from lojas l
    cross join (values ('afiliado'), ('serv_afiliado')) k(cat)
    join custos_pedido c on c.loja_id = l.id and c.categoria = k.cat
    where c.data_pedido >= coalesce(p_inicio, '-infinity'::timestamptz) and c.data_pedido < coalesce(p_fim, 'infinity'::timestamptz)
  ),
  a as (
    select loja_id, order_sn, max(data_pedido) as data_pedido,
      -coalesce(sum(valor) filter (where categoria = 'afiliado'), 0) as comissao,
      -coalesce(sum(valor) filter (where categoria = 'serv_afiliado'), 0) as taxa
    from linhas group by 1,2
    having -coalesce(sum(valor) filter (where categoria = 'afiliado'), 0) > 0
  ),
  b as (select *, case when comissao > 0 then taxa / comissao else null end as razao from a)
  select json_build_object(
    'pedidos_com_afiliado', (select count(*) from b),
    'comissao_total', (select coalesce(round(sum(comissao),2),0) from b),
    'taxa_total', (select coalesce(round(sum(taxa),2),0) from b),
    'razao_media', (select round(avg(razao)*100, 2) from b where razao is not null),
    'fora_da_faixa', (select count(*) from b where razao is null or razao < 0.12 or razao > 0.15),
    'exemplos', (select coalesce(json_agg(json_build_object('order_sn', order_sn, 'comissao', comissao, 'taxa', taxa, 'razao', round(razao*100,2), 'data', data_pedido)), '[]'::json)
                 from (select * from b where razao is null or razao < 0.12 or razao > 0.15 order by comissao desc limit p_limite) x)
  );
$function$;

-- 4) Cobertura do detalhamento: índice (loja, campo, data) coberto.
create or replace function public.cobertura_escrow_bruto(p_loja_ids uuid[] default null, p_inicio timestamptz default null, p_fim timestamptz default null)
returns json
language sql
stable
as $function$
  with lojas as (
    select id from lojas where p_loja_ids is null or id = any(p_loja_ids)
  ),
  ped as (
    -- índice parcial pedidos_shopee_efet_data_idx (loja, data) where shopee e efetivado
    select count(*) as total
    from lojas l
    join pedidos p on p.loja_id = l.id and p.marketplace = 'shopee' and p.pedido_efetivado
    where p.pedido_externo_id not like 'SH-%'
      and p.data_pedido >= coalesce(p_inicio, '-infinity'::timestamptz) and p.data_pedido < coalesce(p_fim, 'infinity'::timestamptz)
  ),
  com as (
    select count(*) as n
    from lojas l
    join custos_pedido c on c.loja_id = l.id and c.campo = 'repasse'
    where c.data_pedido >= coalesce(p_inicio, '-infinity'::timestamptz) and c.data_pedido < coalesce(p_fim, 'infinity'::timestamptz)
  )
  select json_build_object('pedidos', ped.total, 'com_detalhamento', com.n) from ped, com;
$function$;

-- 5) Conferência 4 (fatura de afiliados): só os meses das faturas (antes varria todos os pedidos da loja desde o início).
create or replace function public.conferencia_afiliado_fatura(p_loja uuid)
returns table(mes_validade text, despesa numeric, cobertura numeric, a_comissao numeric, a_total numeric, b_comissao numeric, b_total numeric, c_comissao numeric, c_total numeric, bate text)
language sql
stable
as $function$
  with f as (select * from afiliado_fatura where loja_id = p_loja),
  janela as (
    -- pedidos do mês anterior à fatura mais antiga até o fim da mais recente; repasse pode vir até 3 meses depois
    select ((min(mes_validade)||'-01')::date - interval '1 month') at time zone 'America/Sao_Paulo' as ini,
           ((max(mes_validade)||'-01')::date + interval '1 month') at time zone 'America/Sao_Paulo' as fim
    from f
  ),
  base as (
    select c.order_sn, c.categoria, -c.valor as valor, c.data_pedido, p.recebido_em
    from janela j
    cross join (values ('afiliado'), ('serv_afiliado')) k(cat)
    join custos_pedido c on c.loja_id = p_loja and c.categoria = k.cat
      and c.data_pedido >= j.ini - interval '3 months' and c.data_pedido < j.fim
    left join pedidos p on p.loja_id = c.loja_id and p.pedido_externo_id = c.order_sn and p.marketplace = 'shopee'
    where c.soma
  ),
  cob_ped as (
    select to_char(p.data_pedido at time zone 'America/Sao_Paulo','YYYY-MM') as mes, count(*) as total
    from janela j
    join pedidos p on p.loja_id = p_loja and p.marketplace = 'shopee' and p.pedido_efetivado
      and p.data_pedido >= j.ini and p.data_pedido < j.fim
    group by 1
  ),
  cob_det as (
    select to_char(c.data_pedido at time zone 'America/Sao_Paulo','YYYY-MM') as mes, count(*) as com
    from janela j
    join custos_pedido c on c.loja_id = p_loja and c.campo = 'repasse' and c.data_pedido >= j.ini and c.data_pedido < j.fim
    group by 1
  ),
  agg as (
    -- soma por mês do pedido e mês do repasse antes de cruzar com as faturas (antes: cada fatura × cada linha)
    select to_char(b.data_pedido at time zone 'America/Sao_Paulo','YYYY-MM') as mes_ped,
           to_char(b.recebido_em at time zone 'America/Sao_Paulo','YYYY-MM') as mes_rec,
           b.categoria, sum(b.valor) as valor
    from base b group by 1, 2, 3
  ),
  s as (
    select f.mes_validade, f.despesa,
      round(100.0 * least(coalesce(cd.com,0), coalesce(cp.total,0)) / nullif(cp.total,0), 1) as cobertura,
      round(coalesce((select sum(valor) from agg where categoria = 'afiliado' and mes_ped = f.mes_validade),0),2) as a_comissao,
      round(coalesce((select sum(valor) from agg where mes_ped = f.mes_validade),0),2) as a_total,
      round(coalesce((select sum(valor) from agg where categoria = 'afiliado' and mes_ped = to_char((f.mes_validade||'-01')::date - interval '1 month','YYYY-MM')),0),2) as b_comissao,
      round(coalesce((select sum(valor) from agg where mes_ped = to_char((f.mes_validade||'-01')::date - interval '1 month','YYYY-MM')),0),2) as b_total,
      round(coalesce((select sum(valor) from agg where categoria = 'afiliado' and mes_rec = f.mes_validade),0),2) as c_comissao,
      round(coalesce((select sum(valor) from agg where mes_rec = f.mes_validade),0),2) as c_total
    from f
    left join cob_ped cp on cp.mes = f.mes_validade
    left join cob_det cd on cd.mes = f.mes_validade
  )
  select mes_validade, despesa, cobertura, a_comissao, a_total, b_comissao, b_total, c_comissao, c_total,
    concat_ws(', ',
      case when abs(a_comissao - despesa) <= despesa * 0.01 then 'A: pedido no mês · só comissão' end,
      case when abs(a_total - despesa) <= despesa * 0.01 then 'A: pedido no mês · comissão + taxa' end,
      case when abs(b_comissao - despesa) <= despesa * 0.01 then 'B: pedido no mês anterior · só comissão' end,
      case when abs(b_total - despesa) <= despesa * 0.01 then 'B: pedido no mês anterior · comissão + taxa' end,
      case when abs(c_comissao - despesa) <= despesa * 0.01 then 'C: repasse no mês · só comissão' end,
      case when abs(c_total - despesa) <= despesa * 0.01 then 'C: repasse no mês · comissão + taxa' end
    ) as bate
  from s order by mes_validade;
$function$;

-- 6) Conferência 3 (carteira mês a mês × referência): agrega a carteira uma vez por dia e chave, só no período das referências.
create or replace function public.conferencia_carteira_mes(p_loja uuid)
returns table(mes text, chave text, referencia numeric, autohub numeric, diferenca numeric, ok boolean)
language sql
stable
as $function$
  with ref as (select * from carteira_referencia where loja_id = p_loja),
  lim as (select min(periodo_ini) as ini, max(periodo_fim) as fim from ref),
  dia as (
    select (t.criado_em at time zone 'America/Sao_Paulo')::date as d, chave_referencia_carteira(t.tipo, t.categoria) as chave, sum(t.valor) as v
    from lim
    join carteira_transacoes t on t.loja_id = p_loja
      and t.criado_em >= (lim.ini::timestamp at time zone 'America/Sao_Paulo')
      and t.criado_em < ((lim.fim + 1)::timestamp at time zone 'America/Sao_Paulo')
    group by 1, 2
  ),
  aut as (
    select r.mes, r.chave, coalesce(sum(d.v), 0) as v
    from ref r
    left join dia d on d.chave = r.chave and d.d between r.periodo_ini and r.periodo_fim
    group by r.mes, r.chave
  )
  select r.mes, r.chave, r.valor, round(a.v, 2), round(a.v - r.valor, 2), abs(a.v - r.valor) <= 0.05
  from ref r join aut a on a.mes = r.mes and a.chave = r.chave
  order by r.mes, r.chave;
$function$;

-- 8) Visão mensal (camada 1 + carteira): por loja no índice coberto (loja, categoria, data).
create or replace function public.custos_mensal(p_loja_ids uuid[] default null, p_inicio timestamptz default null, p_fim timestamptz default null)
returns json
language sql
stable
as $function$
  with lojas as (
    select id from lojas where p_loja_ids is null or id = any(p_loja_ids)
  ),
  ped as (
    select to_char(c.data_pedido at time zone 'America/Sao_Paulo', 'YYYY-MM') as mes, c.categoria, round(sum(c.valor),2) as valor,
           count(*) filter (where c.categoria = 'repasse') as pedidos
    from lojas l
    join custos_pedido c on c.loja_id = l.id
    where (c.soma or c.categoria = 'repasse')
      and c.data_pedido >= coalesce(p_inicio, '-infinity'::timestamptz) and c.data_pedido < coalesce(p_fim, 'infinity'::timestamptz)
    group by 1,2
  ),
  cart as (
    select to_char(t.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM') as mes, t.categoria, round(sum(t.valor),2) as valor, count(*) as qtd
    from lojas l
    join carteira_transacoes t on t.loja_id = l.id
    where t.criado_em >= coalesce(p_inicio, '-infinity'::timestamptz) and t.criado_em < coalesce(p_fim, 'infinity'::timestamptz)
    group by 1,2
  )
  select json_build_object(
    'pedido', (select coalesce(json_agg(row_to_json(p) order by p.mes, p.categoria), '[]'::json) from ped p),
    'carteira', (select coalesce(json_agg(json_build_object('mes', c.mes, 'categoria', c.categoria, 'rotulo', rotulo_categoria_carteira(c.categoria), 'valor', c.valor, 'qtd', c.qtd) order by c.mes, c.categoria), '[]'::json) from cart c)
  );
$function$;

-- 9) Conferência 6 (frete do vendedor): índice coberto (loja, categoria, data).
create or replace function public.conferencia_frete_vendedor(p_loja_ids uuid[] default null, p_inicio timestamptz default null, p_fim timestamptz default null, p_limite integer default 50)
returns json
language sql
stable
as $function$
  with lojas as (
    select id from lojas where p_loja_ids is null or id = any(p_loja_ids)
  ),
  f as (
    select c.loja_id, c.order_sn, max(c.data_pedido) as data_pedido, round(sum(c.valor),2) as frete
    from lojas l
    join custos_pedido c on c.loja_id = l.id and c.categoria = 'frete'
    where c.soma
      and c.data_pedido >= coalesce(p_inicio, '-infinity'::timestamptz) and c.data_pedido < coalesce(p_fim, 'infinity'::timestamptz)
    group by 1,2 having abs(sum(c.valor)) > 0.005
  )
  select json_build_object(
    'pedidos', (select count(*) from f),
    'custo_total', (select coalesce(round(-sum(frete) filter (where frete < 0),2),0) from f),
    'credito_total', (select coalesce(round(sum(frete) filter (where frete > 0),2),0) from f),
    'exemplos', (select coalesce(json_agg(json_build_object('order_sn', order_sn, 'frete', frete, 'data', data_pedido)), '[]'::json)
                 from (select * from f order by frete asc limit p_limite) x)
  );
$function$;

-- Motivo principal pela maior linha negativa (uma categoria por pedido).
create or replace function public.motivo_repasse_negativo(p_venda numeric, p_linhas jsonb)
returns text
language plpgsql
immutable
as $function$
declare
  l jsonb;
  pior jsonb;
  campo text; cat text; tipo text; rot text;
  soma_taxas numeric := 0;
  frete numeric := 0;
begin
  for l in select * from jsonb_array_elements(coalesce(p_linhas, '[]'::jsonb)) loop
    if pior is null or (l->>'valor')::numeric < (pior->>'valor')::numeric then pior := l; end if;
    if coalesce(l->>'categoria','') in ('comissao','serv_transacao','serv_item','serv_outros','taxa_outros') then soma_taxas := soma_taxas + (l->>'valor')::numeric; end if;
    if coalesce(l->>'categoria','') = 'frete' then frete := frete + (l->>'valor')::numeric; end if;
  end loop;
  if pior is null then return 'outro'; end if;
  campo := coalesce(pior->>'campo',''); cat := coalesce(pior->>'categoria',''); tipo := coalesce(pior->>'tipo',''); rot := coalesce(pior->>'rotulo','');
  if tipo = 'ESCROW_VERIFIED_MINUS' or cat = 'estorno' then return 'estorno de venda'; end if;
  if cat = 'difal' or rot ilike '%difal%' then return 'DIFAL cobrado em fiscalização'; end if;
  if campo in ('devolucao_vendedor','drc_ajustavel') or tipo = 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED' or cat = 'reembolso' then
    if p_venda is not null and abs((pior->>'valor')::numeric) >= p_venda * 0.95 then return 'devolução/reembolso total'; end if;
    return 'reembolso parcial';
  end if;
  if campo = 'frete_reverso' or rot ilike '%devolu%frete%' or rot ilike '%reverso%' then return 'frete de devolução/logística reversa'; end if;
  if cat in ('afiliado','serv_afiliado','afiliado_ajuste') then return 'afiliado'; end if;
  if cat = 'frete' and p_venda is not null and abs(frete) > p_venda then return 'frete do vendedor maior que a venda'; end if;
  if cat = 'frete' then return 'frete do vendedor maior que a venda'; end if;
  if cat in ('comissao','serv_transacao','serv_item','serv_outros','taxa_outros') then return 'taxas maiores que a venda'; end if;
  return 'outro: ' || coalesce(nullif(rot,''), nullif(tipo,''), campo);
end
$function$;

-- 7) Relatório "Pedidos com repasse negativo": repasse do pedido < 0, ajuste negativo na carteira
--    depois do repasse, ou repasse + ajustes < 0. Motivo principal = maior linha negativa.
create or replace function public.pedidos_repasse_negativo_base(p_loja_ids uuid[], p_inicio timestamptz, p_fim timestamptz)
returns table(loja_id uuid, order_sn text, data_pedido timestamptz, venda numeric, repasse numeric, ajustes numeric, saldo numeric,
              motivo text, linhas jsonb)
language sql
stable
as $function$
  with lojas as (
    select id from lojas where p_loja_ids is null or id = any(p_loja_ids)
  ),
  rep as (
    select c.loja_id, c.order_sn, c.data_pedido, c.valor as repasse
    from lojas l
    join custos_pedido c on c.loja_id = l.id and c.campo = 'repasse'
    where c.data_pedido >= coalesce(p_inicio, '-infinity'::timestamptz) and c.data_pedido < coalesce(p_fim, 'infinity'::timestamptz)
  ),
  aj as (
    -- ajustes da carteira ligados ao pedido, depois do repasse
    select t.loja_id, t.order_sn, sum(t.valor) as ajustes,
      jsonb_agg(jsonb_build_object('origem', 'carteira', 'rotulo', coalesce(t.descricao, t.tipo), 'tipo', t.tipo, 'categoria', t.categoria, 'valor', t.valor) order by t.valor) as linhas
    from rep r
    join carteira_transacoes t on t.loja_id = r.loja_id and t.order_sn = r.order_sn
    where t.valor < 0
      and (t.tipo in ('ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', 'ESCROW_VERIFIED_MINUS', 'ADJUSTMENT_CENTER_DEDUCT') or t.categoria in ('difal', 'reembolso', 'estorno', 'afiliado_ajuste'))
    group by 1, 2
  ),
  cand as (
    select r.*, coalesce(a.ajustes, 0) as ajustes, a.linhas as linhas_cart
    from rep r left join aj a on a.loja_id = r.loja_id and a.order_sn = r.order_sn
    where r.repasse < 0 or a.ajustes is not null
  ),
  ped as (
    select c.loja_id, c.order_sn,
      max(c.valor) filter (where c.campo = 'venda') as venda,
      jsonb_agg(jsonb_build_object('origem', 'pedido', 'rotulo', c.rotulo, 'campo', c.campo, 'categoria', c.categoria, 'valor', c.valor) order by c.valor)
        filter (where c.valor < 0 and (c.soma or c.campo in ('devolucao_vendedor', 'drc_ajustavel', 'ajuste_total'))) as linhas_ped
    from cand k
    join custos_pedido c on c.loja_id = k.loja_id and c.order_sn = k.order_sn
    group by 1, 2
  )
  select k.loja_id, k.order_sn, k.data_pedido, p.venda, k.repasse, k.ajustes, k.repasse + k.ajustes as saldo,
    motivo_repasse_negativo(p.venda, coalesce(p.linhas_ped, '[]'::jsonb) || coalesce(k.linhas_cart, '[]'::jsonb)) as motivo,
    coalesce(p.linhas_ped, '[]'::jsonb) || coalesce(k.linhas_cart, '[]'::jsonb) as linhas
  from cand k
  left join ped p on p.loja_id = k.loja_id and p.order_sn = k.order_sn
  where k.repasse < 0 or k.ajustes < 0;
$function$;

create or replace function public.pedidos_repasse_negativo(p_loja_ids uuid[] default null, p_inicio timestamptz default null, p_fim timestamptz default null, p_limite integer default 200)
returns json
language sql
stable
as $function$
  select coalesce(json_agg(row_to_json(x) order by x.saldo asc), '[]'::json)
  from (
    select b.loja_id, coalesce(l.apelido, l.nome) as loja, b.order_sn, b.data_pedido, p.status,
      (select string_agg(distinct coalesce(nullif(it->>'model_sku',''), it->>'item_sku'), ', ')
         from jsonb_array_elements(case jsonb_typeof(p.dados_pedido->'item_list') when 'array' then p.dados_pedido->'item_list' else '[]'::jsonb end) it) as skus,
      b.venda, b.repasse, b.ajustes, b.saldo, b.motivo, b.linhas
    from pedidos_repasse_negativo_base(p_loja_ids, p_inicio, p_fim) b
    join lojas l on l.id = b.loja_id
    left join pedidos p on p.loja_id = b.loja_id and p.pedido_externo_id = b.order_sn and p.marketplace = 'shopee'
    where b.saldo < 0
    order by b.saldo asc
    limit p_limite
  ) x;
$function$;

create or replace function public.pedidos_repasse_negativo_resumo(p_loja_ids uuid[] default null, p_inicio timestamptz default null, p_fim timestamptz default null)
returns json
language sql
stable
as $function$
  with b as (select * from pedidos_repasse_negativo_base(p_loja_ids, p_inicio, p_fim) where saldo < 0)
  select json_build_object(
    'pedidos', (select count(*) from b),
    'valor', (select coalesce(round(sum(saldo), 2), 0) from b),
    'por_motivo', (select coalesce(json_agg(json_build_object('motivo', m, 'pedidos', q, 'valor', v) order by v), '[]'::json)
                   from (select split_part(motivo, ':', 1) as m, count(*) as q, round(sum(saldo), 2) as v from b group by 1) t),
    'por_loja', (select coalesce(json_agg(json_build_object('loja_id', t.loja_id, 'loja', coalesce(l.apelido, l.nome), 'pedidos', q, 'valor', v) order by v), '[]'::json)
                 from (select loja_id, count(*) as q, round(sum(saldo), 2) as v from b group by 1) t join lojas l on l.id = t.loja_id)
  );
$function$;
