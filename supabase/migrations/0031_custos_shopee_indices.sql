-- T-008 (08/12/2026): a aba Finanças > Custos Shopee não abria (60 s+). As conferências varrem
-- custos_pedido (7 mi de linhas, 2,2 GB) filtrando por campo/categoria sem índice que cubra a consulta.
-- Índices cobertos (index-only scan). Rodar UM POR VEZ (concurrently não roda em bloco de transação).
create index concurrently if not exists custos_pedido_campo_cov_idx
  on public.custos_pedido (loja_id, campo, data_pedido) include (order_sn, valor);
create index concurrently if not exists custos_pedido_cat_cov_idx
  on public.custos_pedido (loja_id, categoria, data_pedido) include (order_sn, valor, soma);
create index concurrently if not exists carteira_loja_order_cov_idx
  on public.carteira_transacoes (loja_id, order_sn) include (tipo, valor, categoria, criado_em);
create index concurrently if not exists carteira_loja_criado_cov_idx
  on public.carteira_transacoes (loja_id, criado_em) include (tipo, categoria, valor, order_sn);
-- contagem de pedidos pagos da Shopee por loja e data (cobertura do detalhamento): index-only scan
create index concurrently if not exists pedidos_shopee_efet_data_idx
  on public.pedidos (loja_id, data_pedido) include (pedido_externo_id)
  where marketplace = 'shopee' and pedido_efetivado;
