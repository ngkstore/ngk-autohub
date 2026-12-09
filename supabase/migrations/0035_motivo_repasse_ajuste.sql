-- T-008: "Ajustes posteriores (total)" (campo ajuste_total) é reembolso depois do repasse: total quando cobre a venda, senão parcial.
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
  if campo in ('devolucao_vendedor','drc_ajustavel','ajuste_total') or tipo = 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED' or cat = 'reembolso' then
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
