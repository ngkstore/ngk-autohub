# Relatórios do Claude Code

Acrescente cada relatório no fim deste arquivo, no formato descrito em `docs/fila/README.md`.

## T-001 — CONCLUÍDA
Data/hora: 16/11/2026, 11:41:42
O que foi feito: carga única de 45 dias das falhas de entrega da NGK (API de pedidos: CANCELLED "Failed Delivery" + rastreio), em duas fatias (0–20 d e 20–45 d) porque a janela inteira estourava os 300 s da função. Regra ajustada: caso em Validar só sai por inspeção no AutoHub ou encerramento pela Shopee (pacote descartado), nunca por tempo — antes havia encerramento automático 7 dias após a meta.
O que foi publicado (commit, migration, cron): commits 6f9d9c1 (sem encerramento por tempo), 4f7d492 (fatia ?dias=45&ate=20); sem migration nem cron novo; o cron de devoluções (15 min) segue com janela de 20 dias.
Números pedidos na tarefa:
1. NGK, falhas de entrega por situação: Validar 39 · Em trânsito 6 · Encerrados 5 (total 50).
2. Casos em Validar (pedido · pacote devolvido ao vendedor em), do mais antigo para o mais novo:
   - 261006VWDVAQEP · 06/10/2026 (41 d)
   - 261001GC74B0XY · 09/10/2026 (38 d)
   - 261001F5B15YSH · 13/10/2026 (34 d)
   - 260929BBJXC8BW · 13/10/2026 (34 d)
   - 2609299TQ9XYRW · 14/10/2026 (33 d)
   - 261003KSCSN53V · 16/10/2026 (31 d)
   - 260921MD36RG73 · 16/10/2026 (31 d)
   - 261001EDFGYP4N · 16/10/2026 (31 d)
   - 261001E91866TX · 17/10/2026 (30 d)
   - 261005RS9VFJWD · 17/10/2026 (30 d)
   - 26100838XQ6M85 · 20/10/2026 (27 d)
   - 2610072CMTCTG8 · 21/10/2026 (26 d)
   - 26100834JK3E0A · 23/10/2026 (24 d)
   - 26100956H1H99W · 23/10/2026 (24 d)
   - 261002HM680EDX · 24/10/2026 (23 d)
   - 2610070U8EX8F4 · 27/10/2026 (20 d)
   - 261013FPJGYFPT · 28/10/2026 (19 d)
   - 261005RW23KVW6 · 28/10/2026 (19 d)
   - 261015N91AUG5X · 29/10/2026 (18 d)
   - 261014JDNA40RM · 30/10/2026 (17 d)
   - 261013FE9GTRT8 · 30/10/2026 (17 d)
   - 2610204NMBX10E · 03/11/2026 (13 d)
   - 261013FJ9EXTAG · 03/11/2026 (13 d)
   - 261002GXHMM6A3 · 03/11/2026 (13 d)
   - 261023DJUGE1T1 · 03/11/2026 (13 d)
   - 26102176T2XTXG · 03/11/2026 (13 d)
   - 261011ARS7Q3P8 · 03/11/2026 (13 d)
   - 261011CEMYAV9S · 03/11/2026 (13 d)
   - 2610191YWS3WV9 · 04/11/2026 (12 d)
   - 261024EGWWCDEH · 04/11/2026 (12 d)
   - 261011AMD895Q4 · 05/11/2026 (11 d)
   - 26101936V2SQD8 · 05/11/2026 (11 d)
   - 261027P7PSA35M · 05/11/2026 (11 d)
   - 261028RUJGM8VQ · 06/11/2026 (10 d)
   - 261026KA466CEN · 07/11/2026 (9 d)
   - 261029VR72PJ7C · 09/11/2026 (7 d)
   - 261026K93GWW4K · 13/11/2026 (3 d)
   - 261027P3HUUNNQ · 13/11/2026 (3 d)
   - 261026KFYQNSEY · 13/11/2026 (3 d)
3. Casos em Validar com mais de 20 dias: 15 de 39.
Dúvidas ou pendências: o Seller Center mostra 25 em "Devolvido ao Vendedor"; aqui são 39 em Validar. Diferença provável: casos que o Seller Center já tirou da lista (validados lá) — conferir contra a lista do SC; se algum já estiver validado, registrar no AutoHub com "Validado, voltou ao estoque".

## T-002 — AGUARDA GABRIEL
Data/hora: 16/11/2026, 11:47:48
O que foi feito: módulo Creators fase 1 escrito, testado (133 testes passam) e publicado no código (commit fba7d10):
- Coleta só-leitura (lib/tiktok/creators.ts): sample_applications/search (todas as páginas), marketplace_creators/{id} (1x por dia por criador), orders/search (30 d na primeira carga, depois incremental), fulfillments/search para amostras aprovadas até constar conteúdo. Backoff próprio para 36009002: espera 2/6/15 s e, se insistir, grava tiktok_api_backoff por 5 min e a rodada para (o cron de 30 min retoma).
- Cálculo puro (lib/creators/calculo.ts): produto parado (estoque UpSeller ≥ 300 e vendas 28 d < 2 %), nota 0–100 (pesos 35/20/15/15/15, bônus +10 parado), sugestão (aprovar ≥ 70 ou ≥ 50 com custo ≤ R$ 40; recusar < 30 com custo > R$ 40; o resto decidir), custo = custo do SKU no UpSeller + frete estimado (R$ 12). Tudo em creators_config por conta.
- Diário (lib/creators/diario.ts): produtos parados (com views e pedidos de 28 d do analytics), nota/sugestão de cada pedido aberto, alerta (criarAlerta + Telegram) de "Aprovar" vencendo em < 12 h.
- Tela /creators (item "Creators" no grupo Vendas): KPIs, fila por prazo com nota, motivos, custo, sugestão e link para o Affiliate Center; aba Produtos parados com os 20 criadores sugeridos; aba Resultado por produto e por criador. Decisão humana só registrada (/api/creators/decidir).
- Fase 2 preparada e DESLIGADA: /api/creators/acoes exige a flag creators_acoes_api (false), confirmação na tela e grava quem aprovou em creators_acoes_log; nenhum endpoint de escrita é chamado (nem com a flag ligada ainda: devolve 501 "não implementada").
- Categoria do produto: o coletor de estoque do TikTok passa a gravar tiktok_produtos (nome, categoria folha de category_chains).
O que foi publicado (commit, migration, cron): commit fba7d10. Migration 0027 NÃO aplicada e crons NÃO adicionados — ver pendências.
Números pedidos na tarefa: ainda não há (a coleta depende da migration).
Dúvidas ou pendências:
1. A ferramenta bloqueou a aplicação da migration 0027 (só cria tabelas e colunas novas) e a edição do vercel.json. Precisa do Gabriel:
   a) aplicar supabase/migrations/0027_creators.sql no painel do Supabase (idempotente);
   b) acrescentar em vercel.json os crons de leitura:
      { "path": "/api/creators/coletar", "schedule": "13,43 * * * *" } e
      { "path": "/api/creators/diario", "schedule": "50 5 * * *" }
   Depois disso, rodar uma vez /api/creators/coletar e /api/creators/diario (ou avisar aqui) para eu registrar os números pedidos (amostras coletadas por sugestão, produtos parados, 10 maiores notas que vencem primeiro).
2. O link para o pedido no Affiliate Center é genérico (página de pedidos de amostra) + id do pedido; não achei URL direta por pedido na documentação.
3. "Visualizações 28 d" vêm do analytics shop_products/performance; se o campo de page views não existir na resposta, a coluna fica "—" e o produto é separado só por pedidos.

## T-002 — PARCIAL
Data/hora: 16/11/2026, 12:00:32
O que foi feito: complemento ao bloco anterior. R-002 aplicada: migrations 0027 e 0028 aplicadas (tabelas do módulo + faixas de frete por peso e peso do produto); frete por faixa de peso do SKU (≤1 kg R$ 12, 1–5 kg R$ 25, 5–15 kg R$ 45, >15 kg R$ 80; sem peso R$ 25 com aviso nos motivos), peso vindo do package_weight do products/search; nota, sugestão e alerta calculados a cada rodada do coletor (30 min); diário só com produtos parados e recálculo. Perfil dos criadores com pedido pendente é coletado primeiro (40 por rodada). Coleta, diário e avaliação rodados manualmente uma vez.
O que foi publicado (commit, migration, cron): commits fba7d10, 2b8a4e5, 52bb24e; migrations 0027 e 0028 aplicadas. Crons NÃO adicionados (ferramenta bloqueia a edição do vercel.json; ver pendências).
Números pedidos na tarefa:
- Pedidos de amostra coletados: 1550 (OVERDUE_CANCELLED 1205, PENDING 181, WITHDRAW_CANCELLED 164).
- Pendentes por sugestão: aprovar 3, recusar 66, decidir 112. Vencem em 24 h: 29; em 72 h: 86. Criadores: 1348 no banco, 40 com perfil já coletado (172 têm pedido pendente; o cron completa em poucas rodadas e as notas sobem quando nível/views entram).
- Produtos parados (estoque ≥ 300 e vendas 28 d < 2 %): 22
   - Ngk Store Kit 2 Formas de Pão Antiaderente em Aço Carbono 15 · estoque 13874 · vendas 28 d 196 · views 28 d — · pedidos 28 d 0 · amostras pendentes 19
   - CLINK Barreira de Água Retenção em Silicone Vedação Area Mol · estoque 9054 · vendas 28 d 29 · views 28 d — · pedidos 28 d 0 · amostras pendentes 0
   - Kit 4 2 1 Cadeiras Chales Eames Eifell Jantar Wood Desing · estoque 7790 · vendas 28 d 6 · views 28 d — · pedidos 28 d 0 · amostras pendentes 11
   - bandeja garçom profissional 40cm antiderrapante emborrachada · estoque 4372 · vendas 28 d 1 · views 28 d — · pedidos 28 d 0 · amostras pendentes 0
   - Mala de viagem Bordo 10KG Padrão Anac  Rodinhas 360 Bagagem  · estoque 2105 · vendas 28 d 0 · views 28 d — · pedidos 28 d 0 · amostras pendentes 1
   - BOLA MÁGICA VOADORA MALUCA TAMANHO GRANDE ORIGINAL COM LED T · estoque 2055 · vendas 28 d 1 · views 28 d — · pedidos 28 d 0 · amostras pendentes 0
   - Lixeira banheiro Pedal 5 Litros Retangular moderna Aço Inox · estoque 1906 · vendas 28 d 0 · views 28 d — · pedidos 28 d 0 · amostras pendentes 1
   - Escova vaso sanitária preta moderna com suporte  Limpeza Hig · estoque 1852 · vendas 28 d 3 · views 28 d — · pedidos 28 d 0 · amostras pendentes 0
   - Kit 5 2 1 Bandeja Profissional Garçom Emborrachada 40cm Inox · estoque 1422 · vendas 28 d 2 · views 28 d — · pedidos 28 d 0 · amostras pendentes 0
   - Cubo Didático Elástico Multi Sensorial Entrelaçado Pedagógic · estoque 1159 · vendas 28 d 0 · views 28 d — · pedidos 28 d 0 · amostras pendentes 0
   - Carrinho de Rolimã Infantil Volante Giratório 360° Rodas Sil · estoque 1048 · vendas 28 d 0 · views 28 d — · pedidos 28 d 0 · amostras pendentes 2
   - Jogo De Panelas Antiaderente 4 Peças Indução E Gás Conjunto  · estoque 798 · vendas 28 d 1 · views 28 d — · pedidos 28 d 0 · amostras pendentes 0
   - Spray Borrifador de Azeite 200ML Vinagre Culinário Pulveriza · estoque 792 · vendas 28 d 0 · views 28 d — · pedidos 28 d 0 · amostras pendentes 0
   - Aparelho de Jantar Porcelana 42 Peças Majesty Silver Jogo Ja · estoque 685 · vendas 28 d 7 · views 28 d — · pedidos 28 d 0 · amostras pendentes 19
   - Limpa Vidro Magnético Limpador Magnético Limpa Vidro Aquário · estoque 649 · vendas 28 d 1 · views 28 d — · pedidos 28 d 0 · amostras pendentes 0
   - Xicara Coração Parede Dupla 90ML vidro borossilicato · estoque 617 · vendas 28 d 5 · views 28 d — · pedidos 28 d 0 · amostras pendentes 1
   - Jogo de Panela Antiaderente Jogo de Panelas Indução Conjunto · estoque 544 · vendas 28 d 2 · views 28 d — · pedidos 28 d 0 · amostras pendentes 5
   - Ventilador de coluna 6 pas 40cm 126w Turbo Silencioso Otmo O · estoque 533 · vendas 28 d 1 · views 28 d — · pedidos 28 d 0 · amostras pendentes 5
   - Garrafa Térmica Inox Café 1 Litro Termolar Lumina Chá Quente · estoque 482 · vendas 28 d 3 · views 28 d — · pedidos 28 d 0 · amostras pendentes 6
   - Frigideira Antiaderente Indução 20 cm Mármore Revestimento c · estoque 470 · vendas 28 d 1 · views 28 d — · pedidos 28 d 0 · amostras pendentes 0
   - Jogo 6 Taças Champagne Champanhe Cristal Bohemia Gastro 220m · estoque 430 · vendas 28 d 7 · views 28 d — · pedidos 28 d 0 · amostras pendentes 1
   - Ventilador 6 pas 126w Mesa 40cm Tubo Silencioso OTMO Oscilan · estoque 309 · vendas 28 d 0 · views 28 d — · pedidos 28 d 0 · amostras pendentes 0
- 10 pedidos de maior nota que vencem primeiro (criador · produto · nota · sugestão · custo · vence):
   - @maniadete · Jogo de Panela Antiaderente Jogo de Panelas I · 66 · decidir · R$ 229,90 · 22/11 17:48
   - @cristiellebr · Aparelho de Jantar Porcelana 42 Peças Majesty · 64 · decidir · R$ 575,42 · 22/11 12:34
   - @dicasdethatah · Garrafa Térmica Inox Café 1 Litro Termolar Lu · 61 · decidir · R$ 74,90 · 22/11 02:13
   - @ketlyn.crys · Aparelho de Jantar Porcelana 42 Peças Majesty · 58 · decidir · R$ 575,42 · 22/11 06:19
   - @elaineshopcasa · Aparelho de Jantar Porcelana 42 Peças Majesty · 57 · decidir · R$ 575,42 · 22/11 19:44
   - @lay_correashop · Carrinho de Rolimã Infantil Volante Giratório · 56 · decidir · R$ 190,07 · 17/11 13:44
   - @gabyshoopttk · Aparelho de Jantar Porcelana 42 Peças Majesty · 56 · decidir · R$ 575,42 · 19/11 17:35
   - @dicasdamay62 · Aparelho de Jantar Porcelana 42 Peças Majesty · 56 · decidir · R$ 575,42 · 21/11 14:35
   - @schirleigarimpodemae · Cozinha infantil grande completa mini fogão p · 56 · decidir · R$ 84,90 · 22/11 09:26
   - @shopviral.kevilin · Kit 4 2 1 Cadeiras Chales Eames Eifell Jantar · 56 · decidir · R$ 81,00 · 22/11 12:03
- Tabelas: tiktok_amostras, tiktok_amostra_envios, tiktok_produtos, tiktok_produtos_parados, creators_config, tiktok_api_backoff, creators_acoes_log (+ colunas em tiktok_criadores). Rotas: /api/creators/coletar (cron 30 min), /api/creators/diario (cron diário), /api/creators/decidir (registro), /api/creators/acoes (fase 2, desligada). Tela: /creators.
Dúvidas ou pendências:
1. Crons: acrescentar em vercel.json { "path": "/api/creators/coletar", "schedule": "13,43 * * * *" } e { "path": "/api/creators/diario", "schedule": "50 5 * * *" } — a ferramenta nega a edição desse arquivo mesmo com a autorização da fila. Até lá, posso disparar as rotas manualmente a cada tick se quiser.
2. Visualizações 28 d: o analytics shop_products/performance não traz page views nessa versão; coluna fica "—" e a separação 'sem visita' × 'visita sem compra' usa só pedidos.
3. Nenhum pedido ficou em 'Aprovar' ainda: as notas estão entre 50 e 66 e o custo das amostras parados (jogo de panelas R$ 229, aparelho de jantar R$ 575) passa de R$ 40; só sobem de faixa quando o perfil (nível, views) entrar. Se quiser, ajusto os cortes em creators_config.
4. Custo da amostra usa o custo do SKU do UpSeller do primeiro SKU com custo do produto; para kits conferir se é o custo do kit montado.

## T-003 — CONCLUÍDA
Data/hora: 17/11/2026, 09:05:22
O que foi feito:
1. Nível e categorias: nível vem de marketplace_creators/{id} → creator_profile.creator_level; categorias de category_gmv_distribution[].category_id (ids de folha, resolvidos para 1º nível pela árvore /product/202309/categories, 2.055 categorias carregadas). GMV, taxa de cumprimento e views/vídeo vêm do próprio sample_applications/search (creator.gmv em BRL, fulfillment_percentage, ec_video_view) e entram na nota na hora, sem depender da rodada de perfis; o GMV do perfil é em USD e fica guardado à parte (gmv_usd). Perfis dos criadores com pedido pendente são coletados primeiro.
   Causas raiz do "nível ?" em produção: (a) item_id/model_id são bigint e perdiam precisão no JS (> 2^53), então as chaves não casavam; (b) PostgREST corta em 1.000 linhas e criadores além do 1.000º ficavam sem perfil na avaliação. Corrigido (ids lidos como texto; consultas paginadas).
2. Escala nível/GMV: o maior entre nível e GMV (BRL) define a faixa (7+/500k=35, 6/200k=31, 5/100k=27, 4/40k=22, 3/15k=16, 2/5k=10, >=1k=5), configurável em creators_config.escala_nivel_gmv.
3. Categoria: igual 15 (mesmo 1º nível ou id em comum), vizinha 8 (casa/cozinha/móveis/eletrodomésticos/têxteis; brinquedos/bebê/moda infantil), outra 3, desconhecida 5 (não zera). Configurável (cat_igual/cat_vizinha/cat_outra/cat_desconhecida).
4. Sugestão: Aprovar se nota >= 70; ou >= 50 e custo <= R$ 40; ou produto parado com nota >= 60 e custo <= R$ 600. Recusar: nota < 30 e custo > R$ 40. Resto: Decidir. Configurável (aprovar_parado_nota, aprovar_parado_custo_max).
5. Peso: products/search não traz package_weight nem category_chains; agora o detalhe do produto (products/{id}) é coletado (40 por rodada, pendentes primeiro) e traz os dois; sem peso ali, usa o do SKU no UpSeller. Hoje nenhum pedido pendente está sem peso.
6. Vendas × pedidos 28 d: "vendas 28 d" = unidades vendidas nos pedidos do TikTok que o AutoHub tem (pedido_itens, por product_id); "pedidos 28 d" e "views 28 d" = total_performance.orders e product_impressions do analytics shop_products/performance. O zero vinha de um campo errado no analytics e do corte de 1.000 linhas no pedido_itens; agora os dois batem (ex.: cadeiras 20 un. × 23 pedidos; formas de pão 437 × 433).
7. Kits: o custo usa o SKU pedido na amostra (ex.: cadeiras K2CADJANTEFND = R$ 112,00 + frete R$ 45 = R$ 157; antes R$ 56 do SKU de 1 cadeira). Motivo mostra "SKU pedido" ou "SKU do produto" (quando o SKU da amostra não casa com nenhuma variação).
8. Crons: vercel.json segue sem os dois crons (bloqueio da ferramenta); a coleta e a avaliação foram disparadas manualmente nesta rodada e continuam sendo disparadas a cada volta do loop.
O que foi publicado (commit, migration, cron): commits 0be7b19 e fb73000; migration 0029 aplicada (escala, categorias, aprovação de parado, usd_brl, categoria/peso do produto, tiktok_categorias). Sem cron novo (pendente no vercel.json).
Números pedidos na tarefa:
- Notas antes → depois (pedidos pendentes):
   - @dicasdamay62 · Aparelho de Jantar Porcelana 42 Peças Ma: 56 → 66 (decidir, custo R$ 595,42) · nível 6, GMV R$ 537.848: 35/35 · cumprimento 93.88%: 19/20 · categoria outra (Utensílios de cozinha): 3/15 · nunca vendeu para a loja: 0/15 · views/vídeo 659: 9/15 · custo: SKU pedido R$ 550.42 + frete R$ 45.00 (10.2 kg)
   - @nandaliveshop: 55 → (pedido não está mais pendente: expirou ou foi decidido)
   - @natmarquesvi · Aparelho de Jantar Porcelana 42 Peças Ma: 52 (aparelho de jantar) / 42 (jogo de chá) → 63 (decidir, custo R$ 570,49) · nível 5, GMV R$ 383.685: 31/35 · cumprimento 78.6%: 16/20 · categoria vizinha (Utensílios de cozinha): 8/15 · nunca vendeu para a loja: 0/15 · views/vídeo 328: 8/15 · custo: SKU pedido R$ 525.49 + frete R$ 45.00 (10.2 kg)
   - @natmarquesvi · L'Hermitage Jogo de chá porcelana comple: 52 (aparelho de jantar) / 42 (jogo de chá) → 63 (decidir, custo sem custo) · nível 5, GMV R$ 383.685: 31/35 · cumprimento 78.6%: 16/20 · categoria vizinha (Utensílios de cozinha): 8/15 · nunca vendeu para a loja: 0/15 · views/vídeo 328: 8/15 · custo: SKU pedido sem custo + frete R$ 45.00 (6 kg)
   - @isabela.marchesi · Kit 4 2 1 Cadeiras Chales Eames Eifell J: 53 → 69 (aprovar, custo R$ 157,00) · nível 5, GMV R$ 457.953: 31/35 · cumprimento 83.55%: 17/20 · categoria outra (Móveis): 3/15 · nunca vendeu para a loja: 0/15 · views/vídeo 379: 8/15 · produto parado: +10 · custo: SKU pedido R$ 112.00 + frete R$ 45.00 (15 kg)
   - @layanecorreaa · Carrinho de Rolimã Infantil Volante Gira: 55 → 67 (aprovar, custo R$ 190,07) · nível 4, GMV R$ 135.858: 27/35 · cumprimento 94.97%: 19/20 · categoria outra (Brinquedos e hobbies): 3/15 · nunca vendeu para a loja: 0/15 · views/vídeo 336: 8/15 · produto parado: +10 · custo: SKU pedido R$ 165.07 + frete R$ 25.00 (1.8 kg)
- Pendentes por sugestão: aprovar 11, decidir 119, recusar 65 (total 195). Sem nível no perfil: 112 (o nível só existe para parte dos criadores; o GMV cobre a faixa). Categoria desconhecida: 45. Custo pelo SKU pedido: 195.
- Pedidos em "Aprovar" (11), por vencimento:
   - @luizfelipeshopcreator · Kit 4 2 1 Cadeiras Chales Eames Eifell Jantar · nota 81 · R$ 157,00 · vence 17/11 00:48
   - @isabela.marchesi · Kit 4 2 1 Cadeiras Chales Eames Eifell Jantar · nota 69 · R$ 157,00 · vence 17/11 07:06
   - @shopping_das_panelas · Kit 3 potes hérmeticos vidro marmita 4 travas · nota 64 · R$ 31,90 · vence 17/11 13:15
   - @layanecorreaa · Carrinho de Rolimã Infantil Volante Giratório · nota 67 · R$ 190,07 · vence 17/11 13:29
   - @lay_correashop · Carrinho de Rolimã Infantil Volante Giratório · nota 68 · R$ 190,07 · vence 17/11 13:44
   - @maurinarochaalves · Kit 4 2 1 Cadeiras Chales Eames Eifell Jantar · nota 60 · R$ 157,00 · vence 18/11 22:09
   - @robertasousas · Jogo de Panela Antiaderente Jogo de Panelas I · nota 66 · R$ 229,90 · vence 20/11 23:15
   - @joycerodriguessm · Ngk Store Kit 2 Formas de Pão Antiaderente em · nota 50 · R$ 23,70 · vence 21/11 21:27
   - @kevilinshop · Kit 4 2 1 Cadeiras Chales Eames Eifell Jantar · nota 60 · R$ 269,00 · vence 22/11 12:03
   - @maniadete · Jogo de Panela Antiaderente Jogo de Panelas I · nota 75 · R$ 230,00 · vence 22/11 17:48
   - @shopcomvarja · Kit 4 2 1 Cadeiras Chales Eames Eifell Jantar · nota 68 · R$ 269,00 · vence 23/11 22:07
- Produtos parados agora: 18 (o aparelho de jantar saiu da lista: 21 vendas em 28 d para 681 em estoque, acima dos 2 %):
   - CLINK Barreira de Água Retenção em Silicone Vedaçã · estoque 9018 · vendas 28 d 93 · pedidos 28 d 88 · views 28 d 172860 · amostras 0
   - Kit 4 2 1 Cadeiras Chales Eames Eifell Jantar Wood · estoque 7765 · vendas 28 d 20 · pedidos 28 d 23 · views 28 d 372308 · amostras 14
   - bandeja garçom profissional 40cm antiderrapante em · estoque 4344 · vendas 28 d 9 · pedidos 28 d 6 · views 28 d 3246 · amostras 0
   - Mala de viagem Bordo 10KG Padrão Anac  Rodinhas 36 · estoque 2086 · vendas 28 d 0 · pedidos 28 d 0 · views 28 d 12992 · amostras 1
   - BOLA MÁGICA VOADORA MALUCA TAMANHO GRANDE ORIGINAL · estoque 2004 · vendas 28 d 16 · pedidos 28 d 9 · views 28 d 3061 · amostras 0
   - Lixeira banheiro Pedal 5 Litros Retangular moderna · estoque 1889 · vendas 28 d 2 · pedidos 28 d 1 · views 28 d 6846 · amostras 1
   - Escova vaso sanitária preta moderna com suporte  L · estoque 1845 · vendas 28 d 10 · pedidos 28 d 7 · views 28 d 6049 · amostras 0
   - Kit 5 2 1 Bandeja Profissional Garçom Emborrachada · estoque 1387 · vendas 28 d 4 · pedidos 28 d 4 · views 28 d 1994 · amostras 0
   - Cubo Didático Elástico Multi Sensorial Entrelaçado · estoque 1156 · vendas 28 d 16 · pedidos 28 d 17 · views 28 d 11671 · amostras 0
   - Carrinho de Rolimã Infantil Volante Giratório 360° · estoque 1041 · vendas 28 d 0 · pedidos 28 d 0 · views 28 d 40616 · amostras 2
   - Jogo De Panelas Antiaderente 4 Peças Indução E Gás · estoque 799 · vendas 28 d 1 · pedidos 28 d 1 · views 28 d 3637 · amostras 0
   - Spray Borrifador de Azeite 200ML Vinagre Culinário · estoque 784 · vendas 28 d 6 · pedidos 28 d 6 · views 28 d 5608 · amostras 0
   - Kit Trave Golzinho Futebol Infantil – 2 Traves + 2 · estoque 642 · vendas 28 d 0 · pedidos 28 d 2 · views 28 d 10523 · amostras 0
   - Limpa Vidro Magnético Limpador Magnético Limpa Vid · estoque 625 · vendas 28 d 1 · pedidos 28 d 1 · views 28 d 4715 · amostras 0
   - Jogo de Panela Antiaderente Jogo de Panelas Induçã · estoque 543 · vendas 28 d 7 · pedidos 28 d 7 · views 28 d 55689 · amostras 5
   - Ventilador de coluna 6 pas 40cm 126w Turbo Silenci · estoque 531 · vendas 28 d 5 · pedidos 28 d 5 · views 28 d 58980 · amostras 4
   - Frigideira Antiaderente Indução 20 cm Mármore Reve · estoque 470 · vendas 28 d 1 · pedidos 28 d 1 · views 28 d 4465 · amostras 0
   - Ventilador 6 pas 126w Mesa 40cm Tubo Silencioso OT · estoque 308 · vendas 28 d 0 · pedidos 28 d 0 · views 28 d 3173 · amostras 0
Dúvidas ou pendências: os dois crons do vercel.json (coletar 13,43 * * * *; diario 50 5 * * *). Enquanto não entram, a fila só atualiza quando eu disparo a coleta a cada volta do loop.

## T-006 — CONCLUÍDA
Data/hora: 17/11/2026, 09:47:44
O que foi feito: conferido o diff do vercel.json (só as 8 linhas dos dois crons do Creators, no fim do bloco crons), commitado e publicado. Parei de disparar a coleta manual.
O que foi publicado (commit, migration, cron): commit 75aaa96 "crons do Creators (coletar 30 min, diario 05h50)"; /api/creators/coletar em 13,43 * * * * e /api/creators/diario em 50 5 * * *. Total de crons no vercel.json: 36.
Números pedidos na tarefa: a Vercel registrou e executou o cron de coleta: no primeiro horário depois da publicação (09:43) a rota rodou sozinha e atualizou as 1.750 amostras às 09:46:42, sem disparo manual. O diário roda às 05h50 (primeira execução amanhã).
Dúvidas ou pendências: o limite de crons do plano não é legível daqui (precisa do painel da Vercel); com 36 crons publicados e aceitos no deploy, o plano atual comporta pelo menos esse número.

## T-004 — CONCLUÍDA
Data/hora: 17/11/2026, 11:09:12
O que foi feito:
- Causa da falta no item B: a coleta listava só pedidos CANCELLED (cancel_reason "Failed Delivery"). Quando o pacote volta ao vendedor, a Shopee muda o pedido para COMPLETED com o pacote em LOGISTICS_DELIVERY_FAILED (conferido pela API nos 29 casos: todos COMPLETED, pacote LOGISTICS_DELIVERY_FAILED, update_time entre 05/10 e 28/10). Correção: a coleta passa a ler CANCELLED (janela de 20 d) e COMPLETED (janela de 1 d no cron, pelo update_time, que muda quando o pacote volta); o detalhe identifica a falha pelo pacote, não pelo status.
- Tipo novo "pacote não retornou" (pacote_nao_retornou, id PNR-<pedido>): falha há mais de 60 dias sem retorno nem descarte; guarda valor, rastreio e dias parado; aba própria "Pacote não retornou" em Devoluções > Disputas. Só leitura e registro: nada foi aberto na Shopee.
- Rota manual: /api/devolucoes/sincronizar?so=falhas aceita status=CANCELLED|COMPLETED, completed=<dias>, ate=<dias> e pedidos=<sn,sn>.
O que foi publicado (commit, migration, cron): commit 6db7f7f; migration 0030 (tipo pacote_nao_retornou, coluna dias_parado). Sem cron novo (o de devoluções de 15 min já chama a coleta de falhas).
Números pedidos na tarefa:
1. Item B: os 29 casos entraram; validar 29.
   Item A (3 sem confirmação no SC): 260921MD36RG73 → falha_entrega/validar (RETURNED_TO_SELLER, voltou 16/10/2026); 260929BBJXC8BW → falha_entrega/validar (RETURNED_TO_SELLER, voltou 13/10/2026); 261001GC74B0XY → falha_entrega/validar (RETURNED_TO_SELLER, voltou 09/10/2026).
2. Totais NGK depois da correção — falha de entrega: Validar 183 · Em trânsito 12 · Encerrados 32; pacote não retornou: 13.
3. Carga de 90 dias (COMPLETED em fatias de 1–3 d; CANCELLED em fatias de 15 d até 95 d): 167 casos além dos listados nos itens A, B e C.
4. Item C (25 de 25 encontrados), por dias parado:
   - 250116KTSRRQ21 · PNR · R$ 19,99 · 647 d · rastreio OFG190681617129261 · BLÇCZN10BR
   - 250117PF5AEFJ7 · PNR · R$ 25,06 · 637 d · rastreio OFG190772200147797 · BLÇCZN10BR
   - 250416DGQKXTNH · PNR · R$ 56,41 · 573 d · rastreio OFG198464649106286 · PORCONINXPTDOLHOM
   - 250503TPA8KY7S · PNR · R$ 19,99 · 558 d · rastreio OFG199917321134067 · MÇCCLNBC
   - 250522J4KXTKMW · PNR · R$ 27,82 · 522 d · rastreio OFG201623441143154 · BLÇCZN10BR
   - 250618SWU3YAK2 · falha_entrega/encerrado · R$ 332,45 · 499 d · rastreio OFG203891042186440 · JARVID
   - 250824NAM202FR · PNR · R$ 88,73 · 445 d · rastreio OFG209732966117623 · LIXINXTAMBAMCLV4
   - 2508172RCVS52Y · PNR · R$ 28,71 · 441 d · rastreio OFG209094922110519 · FORPAO27
   - 250904KJXN3M0S · falha_entrega/encerrado · R$ 19,90 · 424 d · rastreio OFG210673192144557 · KCOP6PA
   - 251012TAB9VXHK · falha_entrega/encerrado · R$ 19,90 · 387 d · rastreio OFG213904471117669 · ASSVID
   - 251011RUTF82J4 · falha_entrega/encerrado · R$ 36,17 · 386 d · rastreio OFG213854514180554 · KCOP6PA
   - 251112GS2W98CC · falha_entrega/encerrado · R$ 44,90 · 363 d · rastreio OFG216576697159487 · PORCONINXPTDOLHOM
   - 2511086X1VHCFY · falha_entrega/encerrado · R$ 19,90 · 362 d · rastreio OFG216238434192044 · ASSVID
   - 251203CHJ6DR94 · falha_entrega/encerrado · R$ 20,33 · 336 d · rastreio OFG218431181153940 · BLÇCZN10BR
   - 251209U8H9BMEY · falha_entrega/encerrado · R$ 19,90 · 333 d · rastreio OFG218936883165704 · ASSVID
   - 251216FKACS033 · falha_entrega/encerrado · R$ 28,02 · 324 d · rastreio OFG219536147115664 · ASSVID
   - 251204EKKR1DYM · falha_entrega/encerrado · R$ 19,90 · 323 d · rastreio OFG218502101163958 · ASSVID
   - 251218M0F1YSGR · PNR · R$ 39,90 · 315 d · rastreio OFG219687700144724 · BATINF5PÇVMV1
   - 251218MRQE5CEQ · falha_entrega/encerrado · R$ 50,90 · 315 d · rastreio OFG219713751126497 · PORCONINXPTDOLHOM
   - 251217KSRFF124 · PNR · R$ 38,05 · 315 d · rastreio OFG219680501152359 · FITBAR
   - 251218N3Q1KQH2 · PNR · R$ 114,93 · 313 d · rastreio OFG219725549122700 · COZBRIGD
   - 251220T75NX3UK · PNR · R$ 19,94 · 311 d · rastreio OFG219901060124106 · BLÇCZN10BR1
   - 2512222HV49P3V · PNR · R$ 29,90 · 300 d · rastreio OFG220087917146077 · FITBAR
   - 2601261P9G8Y0E · PNR · R$ 37,97 · 272 d · rastreio OFG223058301185393 · JGFREDREM3UN
   - 260309P72HPCB8 · falha_entrega/encerrado · R$ 17,90 · 241 d · rastreio OFG226763516119021 · BLÇCZN10BR
   Soma: R$ 1177,57.
Dúvidas ou pendências: valor do item C = total pago pelo comprador no pedido (total_amount); se o ressarcimento for pelo custo, troco para o custo do SKU.

## T-005 — CONCLUÍDA
Data/hora: 17/11/2026, 11:09:12
O que foi feito:
1. Crons: substituído pela T-006 (relatada).
2. Grupo de categoria: o mapa usava nomes genéricos; trocado pelos nomes reais do 1º nível do TikTok BR ("Artigos para casa", "Utensílios de cozinha", "Móveis", "Eletrodomésticos", "Têxteis e artigos de decoração", "Melhorias para o lar" | "Brinquedos e hobbies", "Bebê e maternidade", "Kids' Fashion"). As categorias do criador agora juntam as declaradas (category_ids, as que o Affiliate Center mostra) com as de venda (category_gmv_distribution).
   @dicasdamay62: o TikTok devolve para ela Calçados, Sports & Outdoor e Acessórios de moda (category_ids 603014, 601352, 605248); não há Utensílios de cozinha no perfil pela API, então "outra" é o resultado correto com os dados que a API entrega. Hoje: Aparelho de Jantar Porcelana 42 Peças Ma nota 66 (decidir).
   1º nível dos produtos (parados e com amostra pendente):
   - Artigos para casa · Escova vaso sanitária preta moderna com supor · PARADO
   - Artigos para casa · Limpa Vidro Magnético Limpador Magnético Limp · PARADO
   - Artigos para casa · Lixeira Anti Odor Bebê 12 Litros Lixo Anti Od · 3 amostra(s) pendente(s)
   - Artigos para casa · Lixeira banheiro Pedal 5 Litros Retangular mo · PARADO · 1 amostra(s) pendente(s)
   - Brinquedos e hobbies · Bicicleta Bicicletinha Menino Infantil Aro 12 · 55 amostra(s) pendente(s)
   - Brinquedos e hobbies · BOLA MÁGICA VOADORA MALUCA TAMANHO GRANDE ORI · PARADO
   - Brinquedos e hobbies · Caminhão Brinquedo Iveco Plataforma Trator Re · 2 amostra(s) pendente(s)
   - Brinquedos e hobbies · Caminhão de Controle Remoto Grande Caminhão I · 1 amostra(s) pendente(s)
   - Brinquedos e hobbies · Caminhão Iveco Caminhão Graneleiro Iveco Mini · 1 amostra(s) pendente(s)
   - Brinquedos e hobbies · Carrinho de Rolimã Infantil Volante Giratório · PARADO · 2 amostra(s) pendente(s)
   - Brinquedos e hobbies · Cozinha infantil grande completa mini fogão p · 33 amostra(s) pendente(s)
   - Brinquedos e hobbies · Cubo Didático Elástico Multi Sensorial Entrel · PARADO
   - Brinquedos e hobbies · Kit Trave Golzinho Futebol Infantil – 2 Trave · PARADO
   - Eletrodomésticos · Ventilador 6 pas 126w Mesa 40cm Tubo Silencio · PARADO
   - Eletrodomésticos · Ventilador de coluna 6 pas 40cm 126w Turbo Si · PARADO · 4 amostra(s) pendente(s)
   - Eletrodomésticos · Ventilador de parede 200W Bivolt 3 pas potent · 1 amostra(s) pendente(s)
   - Malas e bolsas · Mala de viagem Bordo 10KG Padrão Anac  Rodinh · PARADO · 1 amostra(s) pendente(s)
   - Melhorias para o lar · CLINK Barreira de Água Retenção em Silicone V · PARADO
   - Móveis · Kit 4 2 1 Cadeiras Chales Eames Eifell Jantar · PARADO · 14 amostra(s) pendente(s)
   - Utensílios de cozinha · Aparelho de Jantar Porcelana 42 Peças Majesty · 26 amostra(s) pendente(s)
   - Utensílios de cozinha · Balança digital cozinha precisão pilhas inclu · 7 amostra(s) pendente(s)
   - Utensílios de cozinha · bandeja garçom profissional 40cm antiderrapan · PARADO
   - Utensílios de cozinha · Frigideira Antiaderente Indução 20 cm Mármore · PARADO
   - Utensílios de cozinha · Garrafa Térmica Café 1 Litro Termolar Magic P · 2 amostra(s) pendente(s)
   - Utensílios de cozinha · Garrafa Térmica Inox Café 1 Litro Termolar Lu · 6 amostra(s) pendente(s)
   - Utensílios de cozinha · Jogo 6 Taças Água Cristal Bohemia Gastro 580m · 4 amostra(s) pendente(s)
   - Utensílios de cozinha · Jogo 6 Taças Cerveja Cristal Bohemia Colibri  · 1 amostra(s) pendente(s)
   - Utensílios de cozinha · Jogo 6 Taças Champagne Champanhe Cristal Bohe · 1 amostra(s) pendente(s)
   - Utensílios de cozinha · Jogo de Panela Antiaderente Jogo de Panelas I · PARADO · 5 amostra(s) pendente(s)
   - Utensílios de cozinha · Jogo De Panelas Antiaderente 4 Peças Indução  · PARADO
   - Utensílios de cozinha · Jogo Refresco 7 Peças Cristal Jarra de suco 1 · 1 amostra(s) pendente(s)
   - Utensílios de cozinha · Kit 3 potes hérmeticos vidro marmita 4 travas · 1 amostra(s) pendente(s)
   - Utensílios de cozinha · Kit 5 2 1 Bandeja Profissional Garçom Emborra · PARADO
   - Utensílios de cozinha · Kit Churrasco de Aço Inox 19 Peças com Maleta · 1 amostra(s) pendente(s)
   - Utensílios de cozinha · L'Hermitage Jogo de chá porcelana completo 23 · 2 amostra(s) pendente(s)
   - Utensílios de cozinha · Ngk Store Kit 2 Formas de Pão Antiaderente em · 19 amostra(s) pendente(s)
   - Utensílios de cozinha · Panela Pressão Indução 4,2 Litros Mimo Style  · 1 amostra(s) pendente(s)
   - Utensílios de cozinha · Spray Borrifador de Azeite 200ML Vinagre Culi · PARADO
   - Utensílios de cozinha · Xicara Coração Parede Dupla 90ML vidro boross · 1 amostra(s) pendente(s)
3. Alerta de @luizfelipeshopcreator (nota 81, venceu 17/11 00:48) e @isabela.marchesi (nota 69, venceu 17/11 07:06): não foi disparado. Causa: a avaliação não rodou entre 16/11 ~12h e 17/11 08:40 (sem cron e sem disparo manual nesse intervalo) e o alerta só considera pedidos ainda não vencidos. O primeiro alerta do Creators saiu às 08:52 de 17/11. Com o cron de 30 min no ar (T-006) isso não se repete.
O que foi publicado (commit, migration, cron): commit 6db7f7f (grupos de categoria e categorias declaradas).
Números pedidos na tarefa: acima.
Dúvidas ou pendências: nenhuma.
Observações da T-004 para conferência:
- Validar 183 é bem mais do que o Seller Center mostra: 87 casos voltaram nos últimos 45 dias, 94 entre 45 e 90 dias e 2 há mais de 90 dias. Os mais antigos provavelmente já saíram da lista "aguardando validação" do Seller Center (validados lá ou fora do prazo). Pela regra da R-003 eles só saem daqui por inspeção no AutoHub; se o Gabriel quiser, uma próxima tarefa pode encerrar em lote os que voltaram há mais de 45 dias.
- Item C: 20 dos 25 viraram "pacote não retornou" (PNR) e entram na aba de Disputas; 5 (250618SWU3YAK2, 250904KJXN3M0S, 251012TAB9VXHK, 251011RUTF82J4, 251112GS2W98CC) têm no rastreio da API o evento "Pedido descartado" (FAILED_DELIVERED) e por isso ficaram encerrados como descartados, embora o Seller Center ainda os mostre como "voltará para você". Conferir esses 5 no Seller Center: se o pacote foi descartado pela transportadora, também cabe pedido de ressarcimento.

## T-007 — CONCLUÍDA
Data/hora: 17/11/2026, 11:16:27
O que foi feito:
1. Correção do relatório da T-004, item C: o certo é 13 "pacote não retornou" (PNR) e 12 falha de entrega encerrada como "descartado pela transportadora" (DISCARDED), conferido no banco. O texto "20 viraram PNR e 5 encerrados" estava errado; a lista linha a linha e o total de 13 PNR estavam certos. Descartados: 260309P72HPCB8, 251216FKACS033, 251204EKKR1DYM, 251012TAB9VXHK, 251209U8H9BMEY, 2511086X1VHCFY, 251011RUTF82J4, 250904KJXN3M0S, 251218MRQE5CEQ, 251112GS2W98CC, 250618SWU3YAK2, 251203CHJ6DR94.
2. A aba "Pacote não retornou" (Devoluções > Disputas) agora mostra também as falhas de entrega descartadas pela transportadora, com o selo "descartado pela transportadora" (os PNR têm o selo "nunca retornou"). O status deles não foi alterado (continuam falha_entrega/encerrado/DISCARDED); a aba os inclui por regra de tela.
3. A aba ganhou tabela própria com as colunas "Pago pelo comprador" (total do pedido) e "Custo do SKU" (catalogo_sku do UpSeller × quantidade), dias parado e rastreio, com linha de total e as duas somas no topo.
4. Nenhum encerramento em lote: os 183 em Validar continuam como estavam.
O que foi publicado (commit, migration, cron): commit 7c9a58f; sem migration nem cron.
Números pedidos na tarefa:
- Item C (25): pago pelo comprador R$ 1177,57 · custo do SKU R$ 514,21 (7 sem custo cadastrado). PNR 13: pago R$ 547,40 · custo R$ 232,71. Descartados 12: pago R$ 630,17 · custo R$ 281,50.
- Aba completa (NGK, todos os PNR + todos os descartados da carga de 90 dias): 45 pacotes · pago R$ 2144,59 · custo do SKU R$ 1165,20 (9 sem custo cadastrado).
Dúvidas ou pendências: nenhuma.

## T-008 — CONCLUÍDA
Data/hora: 08/12/2026, 23:23:53
O que foi feito:
- Diagnóstico: medi cada chamada da aba com os argumentos da tela (4 lojas da conta, 30 dias) pela Management API. Na produção o banco corta consultas do servidor em 25 s, então três delas estouravam e a página esperava até o limite.
- Causa principal: as conferências varriam `custos_pedido` (7,1 mi de linhas, 2,2 GB) sem índice pelo campo (`residual`/`repasse`) nem pela categoria com os valores; e, dentro das funções SQL (planejadas de forma genérica), o filtro `(p_inicio is null or data >= p_inicio)` impedia o banco de usar o intervalo de datas no índice (conferido com EXPLAIN: com valores concretos usa o índice, com o plano genérico varre tudo). Além disso: `conferencia_pedido_carteira` agregava a carteira inteira antes do join; `conferencia_afiliado_fatura` varria todos os pedidos da loja desde o início e cruzava cada fatura com cada linha de afiliado; `cobertura_escrow_bruto` contava pedidos lendo a tabela `pedidos` (2,8 GB).
- Correções no banco: 5 índices cobertos criados sem travar as tabelas (`custos_pedido` por loja+campo+data e loja+categoria+data; `carteira_transacoes` por loja+pedido e loja+data; `pedidos` parcial Shopee+efetivado por loja+data); filtros de data reescritos como `data >= coalesce(p_inicio, '-infinity')` em todas as funções da aba; carteira só dos pedidos do período; fatura só nos meses das faturas e agregada por mês antes de cruzar; carteira mês a mês agregada por dia uma vez.
- Tabelas derivadas (pg_cron no banco): `custos_resumo_dia` (loja, dia, categoria) para a visão mensal — conferida contra a soma direta de NGK em novembro, bate ao centavo — refeita a cada hora para os últimos 45 dias (`rebuild-custos-dia`, 17 * * * *) e inteira às 04h37 (`rebuild-custos-dia-total`); `afiliado_fatura_conf` com o resultado da conferência 4, refeita a cada hora (`rebuild-afiliado-fatura`, 19 * * * *).
- Tela: a visão mensal e a consulta de pedido carregam primeiro; as conferências e o relatório novo vêm em blocos `<Suspense>` independentes, cada chamada protegida (erro ou mais de 20–25 s mostra "não carregou" sem derrubar a página); `maxDuration = 60` na página de Finanças.
- Relatório novo "Pedidos com repasse negativo" na aba Custos Shopee (loja e período do topo, exportar CSV): RPCs `pedidos_repasse_negativo(p_loja_ids, p_inicio, p_fim, p_limite)` e `pedidos_repasse_negativo_resumo(...)`, base `pedidos_repasse_negativo_base` e classificador `motivo_repasse_negativo` (maior linha negativa; "Ajustes posteriores" conta como reembolso, total quando cobre a venda). Teste de produção tela × banco em `tests/producao/repasseNegativo.test.ts`.
- Logs da Vercel: não tenho acesso daqui (precisa de token da Vercel); a confirmação foi pelos tempos medidos com o mesmo cliente e a mesma chave do servidor.
O que foi publicado (commit, migration, cron): commits 3ec9271, cd111fe, f60373b; migrations 0031 (índices), 0032 (funções), 0033 (margem), 0034 (tabelas derivadas + 3 jobs pg_cron), 0035 (motivo). Build de produção local ok; 140 testes passam.
Números pedidos na tarefa:
1. Tempo de cada RPC (Management API, chamadas uma a uma; inclui ~0,7 s de ida e volta):

| RPC | Antes (30 d) | Depois (30 d) | Depois (90 d) |
|---|---|---|---|
| custos_mensal | 8.5 s | 2.7 s | 6.2 s |
| conferencia_pedido_fecha | 94.1 s | 0.7 s | 0.8 s |
| conferencia_pedido_carteira | 13.0 s | 1.0 s | 1.4 s |
| conferencia_afiliado_taxa | 69.1 s | 0.8 s | 0.8 s |
| conferencia_frete_vendedor | 6.9 s | 0.9 s | 1.0 s |
| conferencia_carteira_desconhecidos | 0.5 s | 0.8 s | 0.6 s |
| cobertura_escrow_bruto | 16.4 s | 1.6 s | 0.7 s |
| conferencia_carteira_mes (697c3bf2) | 1.1 s | 1.1 s | 0.7 s |
| conferencia_carteira_mes (329df5fb) | 22.2 s | 1.0 s | 1.1 s |
| conferencia_afiliado_fatura (329df5fb) | 94.4 s | 8.9 s | 10.8 s |

   A conferência da fatura (sem período) agora é lida da tabela derivada pela tela (~1 s); a função continua existindo para o cron. `custos_mensal` passou a ler `custos_resumo_dia`.
2. Carregamento da aba depois da correção, simulando o servidor (cliente supabase com a chave de serviço, os três blocos em paralelo, 4 lojas):
   - 30 dias: visão mensal 2.4 s · conferências 2.6 s · repasse negativo 2.8 s · página completa 2.8 s (antes: mais de 60 s e não renderizava).
   - 90 dias: visão mensal 1.3 s · conferências 2.3 s · repasse negativo 3.2 s · página completa 3.2 s (antes: mais de 60 s e não renderizava).
3. Pedidos com repasse negativo (saldo final < 0), últimos 90 dias:

   **NGK Shopee (90 dias)**
   - Pedidos com saldo negativo: 293 · total R$ -9.160,24
   - Por motivo: devolução/reembolso total 225 (R$ -8.039,47); reembolso parcial 48 (R$ -500,90); estorno de venda 7 (R$ -368,36); frete do vendedor maior que a venda 13 (R$ -251,51)
   - 15 maiores (pedido · data · SKU · venda · saldo · motivo):
   - 261011AQMB3XY0 · 10/10/2026 · CLIAR220V · R$ 0,00 · R$ -304,72 · devolução/reembolso total
   - 261016PUJXBW3X · 15/10/2026 · CLIAR220V · R$ 889,90 · R$ -294,98 · devolução/reembolso total
   - 261012ESAF08PA · 12/10/2026 · CLIAR127V · R$ 0,00 · R$ -228,48 · devolução/reembolso total
   - 261003N5HW1ST6 · 03/10/2026 · CLIAR220V · R$ 869,90 · R$ -200,52 · devolução/reembolso total
   - 2610070YR5KEKK · 06/10/2026 · CLIAR220V · R$ 0,00 · R$ -200,11 · devolução/reembolso total
   - 261014KV28RK6E · 14/10/2026 · CLIAR220V · R$ 889,90 · R$ -183,53 · devolução/reembolso total
   - 2609165V55KPG6 · 15/09/2026 · CLIAR220V · R$ 849,90 · R$ -181,53 · devolução/reembolso total
   - 260912TPY0D2NB · 12/09/2026 · CLIAR220V · R$ 819,90 · R$ -159,20 · devolução/reembolso total
   - 26100704EGK718 · 06/10/2026 · MALVIAPT · R$ 177,90 · R$ -158,97 · devolução/reembolso total
   - 261014JMX0APJM · 13/10/2026 · CLIAR220V · R$ 889,90 · R$ -152,36 · devolução/reembolso total
   - 261014KV9GK7VD · 14/10/2026 · BICARO16SPD · R$ 0,00 · R$ -138,50 · devolução/reembolso total
   - 2610070TBMSPBW · 06/10/2026 · CARROLRS · R$ 0,00 · R$ -138,50 · devolução/reembolso total
   - 261022AQ5JXU3T · 22/10/2026 · CLIAR127V · R$ 889,90 · R$ -129,46 · devolução/reembolso total
   - 261011AFKFAPXN · 10/10/2026 · CLIAR127V · R$ 0,00 · R$ -108,96 · devolução/reembolso total
   - 261024E2EC00XN · 23/10/2026 · CLIAR127V · R$ 0,00 · R$ -108,96 · devolução/reembolso total

   **Pitibiribas Shopee (90 dias)**
   - Pedidos com saldo negativo: 64 · total R$ -3.364,95
   - Por motivo: devolução/reembolso total 52 (R$ -3.073,39); reembolso parcial 11 (R$ -281,08); frete do vendedor maior que a venda 1 (R$ -10,48)
   - 15 maiores (pedido · data · SKU · venda · saldo · motivo):
   - 26100952T49YJ1 · 08/10/2026 · QUAELEAZ · R$ 0,00 · R$ -184,68 · devolução/reembolso total
   - 261106KET17YCR · 06/11/2026 · QUAELEAZ · R$ 0,00 · R$ -174,47 · devolução/reembolso total
   - 261003N8C6QV3S · 03/10/2026 · QUAELEAZ · R$ 0,00 · R$ -166,76 · devolução/reembolso total
   - 261014KVR7P55D · 14/10/2026 · BICARO16SPD · R$ 0,00 · R$ -131,22 · devolução/reembolso total
   - 261018V0TAG9MR · 17/10/2026 · CARROLAZ · R$ 0,00 · R$ -109,00 · devolução/reembolso total
   - 2610070K99KK2Q · 06/10/2026 · QUAELEAZ · R$ 519,00 · R$ -100,86 · devolução/reembolso total
   - 2609250YGP7VGF · 25/09/2026 · QUAELEVM · R$ 519,00 · R$ -100,28 · devolução/reembolso total
   - 261024EWVC4PP4 · 24/10/2026 · QUAELEVM · R$ 0,00 · R$ -96,84 · devolução/reembolso total
   - 261003KPE1YN4P · 02/10/2026 · QUAELEVM · R$ 519,00 · R$ -92,34 · devolução/reembolso total
   - 260913UYY1WV7E · 12/09/2026 · QUAELERS · R$ 478,90 · R$ -92,18 · devolução/reembolso total
   - 260930C55GYA1H · 29/09/2026 · QUAELEAZ · R$ 519,00 · R$ -86,27 · devolução/reembolso total
   - 2611221S101AU8 · 22/11/2026 · MOTELEVA · R$ 366,90 · R$ -79,85 · devolução/reembolso total
   - 261103AMX34J6R · 02/11/2026 · CARROLRS · R$ 249,90 · R$ -75,39 · devolução/reembolso total
   - 261006UG3VADWT · 05/10/2026 · QUAELEAZ · R$ 519,00 · R$ -74,12 · devolução/reembolso total
   - 26110289RFG800 · 01/11/2026 · CARROLAZ · R$ 0,00 · R$ -74,12 · devolução/reembolso total


   Observação: venda R$ 0,00 é devolução total (merchant_subtotal zera); o saldo negativo é o que a loja perdeu além da venda (frete e taxas que não voltam). O climatizador (CLIAR220V/127V) concentra os maiores na NGK; o quadriciclo elétrico (QUAELE*) na Pitibiribas.
4. Margem (aba Produtos & Margem):
   - CARROLAZ −100%: era a linha do TikTok. O preço médio somava uma venda de R$ 184,79 com um pedido de amostra a R$ 0 (pedidos de afiliado/criador com valor zero) → R$ 92,40. Corrigido no cálculo (migration 0033): pedido a preço zero não entra no preço médio de `variacoes_resumo`; o custo dele continua no CMV. Agora: TikTok R$ 184,79 → margem −10,2%; Shopee NGK R$ 211,97 → −8,3%; Pitibiribas R$ 230,06 e R$ 237,52 → −2,8% e +0,2% (custo R$ 165,07 com taxa Shopee de ~24%: margem real apertada, não é erro).
   - ABRVIN −36% (TikTok) e −121% (Shopee NGK): custo cadastrado. O custo manual em `custos_variacao` é R$ 26,50 na NGK/Pitibiribas e R$ 18,90 no TikTok, mas o custo do UpSeller (`catalogo_sku`) é R$ 12,50. Com R$ 12,50 a margem na Shopee NGK seria cerca de −31% (preço médio R$ 15,52 com taxa de 44%: item barato com taxa fixa) e no TikTok cerca de −4%. Não alterei custos cadastrados.
Dúvidas ou pendências:
- ABRVIN: confirmar qual custo vale (R$ 12,50 do UpSeller ou os R$ 26,50/18,90 manuais) e corrigir em Produtos & Margem; se o UpSeller for a fonte certa, uma próxima tarefa pode fazer a margem usar o custo do UpSeller quando o manual divergir.
   Correção da linha custos_mensal na tabela acima: com a tabela derivada `custos_resumo_dia`, medida depois de tudo publicado: 1.2 s (30 d) e 1.3 s (90 d), contra 8,5 s antes.

## T-009 — PARCIAL (AGUARDA GABRIEL: chave de parceiro da Shopee expirou)
Data/hora: 13/12/2026, 23:27:12
O que foi feito:
- Política nova nos dois robôs (Shopee e TikTok), num bloco único em `lib/chat/comum.ts` (`politicaAtendimento`), usado por `montarSystem` de cada plataforma: o robô resolve e não promete retorno, com as regras da tarefa (devolução/defeito/item errado → Devolução/Reembolso pelo app com o caminho; peça avulsa → não enviamos, reembolso parcial pelo app; cancelamento; troca de cor/modelo/voltagem → cancelar e comprar a certa; envio/atraso → status real + Garantia/Suporte da plataforma; pagamento/reembolso → a própria plataforma; climatizador → garantia com a OTMO; NF → disponível no pedido, insistiu = escala; outros canais e parceria → resposta direta).
- A IA agora devolve também `sem_pergunta` e `motivo_escala`. Agradecimento/ok/figurinha/mensagem apagada: não responde nem escala (marca tratada). Escala SÓ com motivo da lista (desconto, frete pela loja, NF reemitida, jurídico/Procon/Reclame Aqui) e mesmo assim a resposta útil é ENVIADA; `precisa_humano` sem esses motivos vira resposta normal.
- Travas no código: resposta com promessa de retorno ("alguém da equipe vai…", "seu caso está com a equipe", "te retornamos", "deixei marcado"…) pede uma reescrita; se insistir, não envia. As mensagens prontas de espera ("Seu caso já está com a nossa equipe…") foram removidas; anexo sem texto: pede detalhes, na 2ª vez orienta Devolução/Reembolso, depois fica quieto. TikTok: parceria explícita na última fala recebe a orientação do canal de afiliados (a simulação mostrou a IA respondendo sobre estoque para um afiliado).
- Passivo: rota `/api/chat/passivo` (só cron/admin; sem `enviar=1` é simulação; envio exige `tarefa=T-NNN`) dá a resposta final às conversas "aguardando humano" dentro da janela de 7 dias. Cada envio/resolução gravado em `plataforma_gravacoes` (tarefa, loja, conversa, ação, texto, resposta da plataforma). Cópia das 1.137 conversas escaladas antes da mudança em `chat_conversas_bkp_t009`.
- Tela Atendimento Pendente: total real (função `atendimento_pendente_contagem`, sem o corte de 200) e um quadro por loja com os motivos; cada conversa mostra o motivo da escala; o texto do topo explica que ali só ficam os casos que o Gabriel decide.
O que foi publicado (commit, migration, cron): commits 1ac7cf6, 72bc84b, 0ec18f0 (TikTok: erro interno 36009003 não conta como fora da janela), 7cc5c66 e dddd974; migration 0036_chat_politica_t009 (tabela `plataforma_gravacoes` + função de contagem), aplicada. Cron da Shopee (`/api/shopee/chat/responder`) alterado: TEMPORÁRIO, a cada ~10 min, com folga na rodada, responde até 5 conversas do passivo de NGK e Pitibiribas (tarefa T-009, auditado); para sozinho quando o passivo zera e o lote para no primeiro erro de chave/token. Remover o bloco depois. 149 testes passam (9 novos em `tests/chatPolitica.test.ts`); build ok.
O que foi gravado em plataforma (tabela `plataforma_gravacoes`, tarefa T-009):
- NGK TikTok: 18 mensagens enviadas (uma resposta final por conversa), 1 resolvida sem envio (sem pergunta). Nenhuma escalada.
- Shopee: 0 mensagens. Todas as tentativas (20) voltaram `error_partner_key_expired`; nada foi enviado e as conversas continuam na fila.
- Sem envio (só banco): 742 conversas fora da janela marcadas como resolvidas (NGK Shopee 370, Pitibiribas 313, NGK TikTok 59).
Números pedidos na tarefa:
1. Conversas escaladas antes (contagem real, não a amostra de 200): NGK Shopee 444, Pitibiribas Shopee 383, NGK TikTok 77 (quase todas "aguardando_humano", ou seja, o robô prometeu retorno). Fora do escopo da tarefa, não mexi: Bild 148, Facilita 44, Tudo aki 41.
2. Depois:
   - NGK TikTok: 18 respondidas, 1 sem pergunta resolvida sem envio, 58 fora da janela (mais de 7 dias) resolvidas sem envio; continuam escaladas: 0.
   - NGK Shopee: 370 fora da janela resolvidas sem envio; 0 respondidas; continuam na tela: 74 (72 do passivo dentro da janela esperando a chave + 1 bloqueio antigo + 1 de confiança baixa).
   - Pitibiribas Shopee: 313 fora da janela resolvidas sem envio; 0 respondidas; continuam na tela: 70 (passivo dentro da janela esperando a chave).
3. Exemplos de respostas enviadas (cliente · pergunta · resposta), todos do TikTok porque a Shopee está recusando envio:
   1. perola2408 · "Sou afiliado do Tik Tok shop, gostaria de saber se vcs querem fechar parceria?" · "Obrigado pelo interesse em trabalhar com a gente! Esse assunto é tratado no canal de afiliados do TikTok Shop: no Centro de Criadores > Afiliado você encontra a nossa loja, adiciona os produtos à sua vitrine e fala com a equipe de parcerias pelo chat de afiliados. Por aqui é só o atendimento de pedidos 🙏"
   2. gessica.lima.silv88 · "Por que de menina tava disponível aí eu peguei a Rosinha flow" · "Desculpe a demora! Pelo que está no anúncio, a variante FLOWER é a estampa floral, mas o nome do modelo aparece como masculino, então confira a descrição e as fotos do anúncio para ver se é a versão de menina. Se o pedido ainda não foi enviado, dá para cancelar em Pedidos > o pedido > Cancelar e comprar a opção que você quer. Se já chegou e não é o que você esperava, abra Devolução/Reembolso em Pedidos > o pedido > Devolver, escolha o motivo e anexe fotos."
   3. user026455350 · "Quando o meu pedido chegará?" · "Desculpe pela demora! Pelo que aparece aqui, o pedido consta como entregue, mas se o pacote não chegou, o caminho é o Suporte do TikTok Shop: Perfil > Suporte ao cliente > Fale conosco, levando o rastreio e o comprovante de entrega dos detalhes do pedido. Sobre a reposição, não tenho previsão por aqui; fique de olho no anúncio, que mostra a disponibilidade das variações na hora da compra."
   4. felipecoutinho03 · "vem com a cesta do aranha" · "Desculpe a demora! Não tenho a informação de quais itens acompanham a versão do Homem Aranha aqui. Confira a descrição do anúncio e as fotos do produto, que mostram o que vem na caixa. Se a cesta não aparecer ali, ela não acompanha esse modelo."
   5. gabrielasantiago172 · "Porque meu pedido está demorando tanto?" · "Desculpe a demora na resposta! Eu não consigo ver o andamento do seu pedido daqui, mas você acompanha o rastreio em Pedidos, abrindo o pedido e tocando em Rastrear no app. Se o prazo já passou ou o rastreio parou, o Suporte do TikTok Shop resolve direto em Perfil > Suporte ao cliente > Fale conosco. Sobre o tamanho, me diga qual produto é e a idade ou altura da criança que eu te ajudo a escolher, e as medidas também estão na descrição do anúncio."
   6. annyinhasilva382 · "oie" · "Desculpe pela demora! Não tenho como ver o produto daqui, então não consigo indicar o tamanho ideal com segurança. As medidas, o modo de uso e o que vem na caixa estão na descrição do anúncio, e as opções disponíveis aparecem nas variações na hora de comprar. Se já pagou, o acompanhamento do pedido fica em Pedidos no app do TikTok Shop."
   7. interessa.nao · "ok" · "Desculpa a demora! Sobre a versão Homem Aranha, as opções disponíveis aparecem nas variações do anúncio na hora de comprar, e a descrição traz os detalhes do produto. Se me disser qual produto você quer, eu te ajudo por aqui mesmo."
   8. mayaramaattoos · "Por favor, não coloquem nota com valor junto; pois é um presente." · "Desculpe pela demora em responder. Como o pedido já foi enviado e consta como entregue, não consigo mais alterar a nota por aqui. Se o pacote ainda não chegou, aguarde 1 a 2 dias, pois o rastreio pode atualizar depois. Você pode acompanhar em Pedidos > o pedido > Rastrear no app, e se passar do prazo, fale com o Suporte do TikTok Shop em Perfil > Suporte ao cliente > Fale conosco."
   9. anderson.andrade0831 · "selecionei a opção homem, ela se refere ao homem aranha?" · "Desculpe a demora! Como o pedido consta como entregue e você não recebeu, abra a Devolução/Reembolso pelo app em Pedidos > o pedido > Devolver/Reembolsar, escolha o motivo e anexe fotos se tiver. Sobre a opção "homem", confira a imagem e a descrição da variação no anúncio, porque não consigo confirmar daqui se é a do Homem Aranha."
   10. bencio.aquino · "acabei de conpra que ria sabe si vem com 4" · "Desculpa a demora! Não consigo confirmar daqui se a cinta com catraca vem em kit de 4 peças. Essa informação está na descrição do anúncio e nas opções de variação, que aparecem na hora de escolher a compra. Se o kit não estiver lá, a quantidade que você vai receber é a indicada no anúncio."
   Simulação da Shopee (NGK, sem envio), para comparar: troca de ventilador 147 W → 200 W recebeu "a loja não faz troca de potência depois de pago; como está em preparação, cancele em Eu > Minhas Compras > o pedido > Cancelar pedido e compre o de 200 W"; caixa amassada pedindo reembolso parcial do motor foi escalada como frete_loja, com o caminho da Devolução/Reembolso enviado; atraso recebeu o prazo de despacho real (vencido em 09/12) e o caminho da Central de Ajuda.
   Qualidade: algumas respostas do TikTok saíram genéricas quando a última fala do cliente era "oi" ou "ok" depois de uma pergunta antiga (a IA respondeu a pergunta antiga). Não prometem retorno, mas ficaram menos precisas que as da Shopee, que tem os pedidos do cliente no contexto.
4. Taxa de escala das últimas 24 h depois da mudança: ainda não dá para medir. A política entrou em produção às ~23h15 de 13/12 e a Shopee está parada. No passivo do TikTok: 0 escaladas em 19 conversas. Complemento com as 24 h completas quando a Shopee voltar.
Dúvidas ou pendências:
- AGUARDA GABRIEL: a Live API Partner Key do app da Shopee expirou hoje (13/12). Desde as 12h58 (Brasília) nada da Shopee funciona nas 5 lojas: sync de chat, respostas do robô e sync de pedidos (último pedido atualizado e última resposta do robô às 12h58). É por isso que os chats de hoje não foram respondidos. Precisa: (1) no Shopee Open Platform Console, resetar a Live Partner Key do app principal; (2) atualizar `SHOPEE_PARTNER_KEY` na Vercel e fazer redeploy. Não fiz porque é chave/variável da Vercel. Assim que voltar, o cron responde sozinho o passivo dentro da janela (até 5 por loja a cada ~10 min); o que sair dos 7 dias nesse meio tempo fica como fora da janela.
- O commit 72bc84b levou junto, sem querer, a edição local do `CLAUDE.md` (seção da fila, ampliação de 16/11). Não tem segredo; ficou publicado no repositório. Se não era para ir, avise que eu reverto.
- Bild, Facilita e Tudo aki têm 233 conversas no passivo antigo. A política nova já vale para as mensagens novas dessas lojas, mas o passivo delas só roda com uma tarefa pedindo.

## T-009 — CONCLUÍDA (complemento depois da chave da Shopee renovada)
Data/hora: 13/12/2026, 23:43:55
O que foi feito:
- O Gabriel renovou a chave de parceiro da Shopee. Às ~23h30 de 13/12 voltaram o sync de pedidos e de chat nas 5 lojas e o envio do robô (o sync de chat da NGK voltou às 23h42).
- Rodei o passivo dentro da janela pela rota `/api/chat/passivo` (tarefa T-009, auditado em `plataforma_gravacoes`) até zerar nas duas lojas. O cron já tinha respondido as primeiras 10 antes.
- Removi do cron da Shopee o bloco temporário do passivo (commit 1f6866b), que não tinha mais o que fazer.
O que foi gravado em plataforma (Shopee, tarefa T-009):
- NGK Shopee: 71 respostas enviadas (66 resolvidas e 5 enviadas e escaladas); 1 resposta recusada pela Shopee por palavra bloqueada, substituída pela orientação padrão e mantida na tela.
- Pitibiribas Shopee: 72 respostas enviadas (66 resolvidas e 6 enviadas e escaladas).
- As 20 linhas "erro" da tabela são as tentativas anteriores com a chave expirada; nada foi enviado nelas.
Números finais:
1. Antes: NGK Shopee 444, Pitibiribas Shopee 383, NGK TikTok 77.
2. Depois (as 3 lojas):
   - Respondidas: NGK Shopee 71, Pitibiribas 72, NGK TikTok 18.
   - Resolvidas sem envio: fora da janela NGK Shopee 370, Pitibiribas 313, NGK TikTok 58; sem pergunta: NGK TikTok 1.
   - Ainda na tela, cada uma com resposta útil enviada:
     - NGK Shopee: 3 ameaça jurídica, 1 frete pela loja, 1 NF reemitida, 1 bloqueada pela Shopee, mais 2 antigas (1 anexo com confiança baixa e 1 fora da janela da regra antiga).
     - Pitibiribas: 4 desconto, 5 frete pela loja.
     - NGK TikTok: 0.
3. Mais 10 exemplos (Shopee, sorteados):
   1. NGK Shopee · xa00evpa5u · "?" · "Oii, peço desculpas pela demora e por todo o susto 😔 Como a sanduicheira está dando choque, o caminho é abrir a Devolução/Reembolso pelo app em Eu > Minhas Compras > o pedido 261120QEFFNDXJ, escolhendo o motivo e anexando as fotos ou vídeo por lá. A Shopee analisa e a loja aprova por aí. Até lá, desligue da tomada e não use. Pela devolução você consegue pedir reembolso; a troca por outra unidade não é feita por aqui, então o reembolso é o caminho pelo app."
   2. NGK Shopee · joilmamiralvasanfosdejes · "Vou ter que procurar meus direitos" · "Oii, peço desculpas pela demora 😔 Sinto muito que a balança tenha chegado quebrada. Para resolver pelo app, vá em Eu > Minhas Compras > pedido 2611257S2TQMM5 > Devolução/Reembolso, escolha o motivo (produto quebrado) e anexe fotos do defeito. A Shopee analisa e a loja aprova por lá; se o app não deixar abrir, fale com a Shopee em Eu > Central de Ajuda > Fale com a Shopee." (escalada: juridico)
   3. Pitibiribas Shopee · cicerofabianodasilvafabi · "Do produto" · "Desculpa pela demora e pelo transtorno, de verdade. Pelo que você contou, a devolução já foi feita, então o reembolso depende da análise da Shopee. Confira o andamento em Eu > Minhas Compras > o pedido > Devolução/Reembolso. Se o reembolso ainda não caiu ou a parcela continua sendo cobrada, fale com a Shopee pelo app em Eu > Central de Ajuda > Fale com a Shopee 😊"
   4. Pitibiribas Shopee · karenlarissa484 · "Sabe me dizer se demora muito?" · "Oi! Tudo bem? Desculpa a demora e sinto muito que a roda tenha rachado tão cedo. Como o pedido 2610071KFE8CNU já foi entregue, o caminho pelo app é abrir Eu > Minhas Compras > o pedido > Devolução/Reembolso, escolher o motivo de defeito e anexar fotos da roda rachada; a Shopee analisa e a loja aprova por lá. Se quiser só a peça avulsa, a loja não envia peça sozinha, então o reembolso parcial pelo app é o caminho 😊" (escalada: frete_loja)
   5. Pitibiribas Shopee · 5vf_u05wi6 · "Isso era um presente" · "Oi! Tudo bem? Desculpa a demora. Sobre o reembolso, a janela pode ter passado, mas a Shopee analisa a Devolução/Reembolso que você abriu, então anexe por lá as fotos do produto, da embalagem e do plástico bolha. Se o prazo estiver vencido, o caminho é a Garantia Shopee: em Eu > Central de Ajuda > Fale com a Shopee 😊"
   6. Pitibiribas Shopee · joanasilvacordero · "Eu acho que isso é muita falta de responsabilidade a gente faz um pedido de uma coisa e vem outra coisa no lugar do pedido que a gente faz p" · "Oi! Tudo bem? Sinto muito pela demora e pelo transtorno. Você recebeu outro item no lugar da bola, então o caminho é abrir a Devolução/Reembolso pelo app em Eu > Minhas Compras > o pedido 261208BJWT1GRJ > Devolução/Reembolso, escolhendo o motivo de item errado e anexando fotos do que chegou. Como o pedido já aparece em devolução/reembolso, confira o andamento ali mesmo 😊"
   7. NGK Shopee · dylanvargasdemellomarque · "Muito obrigado" · "Oii, peço desculpas pela demora 😊 Não consigo alterar o endereço de entrega por aqui. O pedido 2612078V11JCJ4 está em rota e a transportadora tenta entregar de novo; se ninguém estiver em casa, ele fica disponível para nova tentativa. Pelo app da Shopee, em Eu > Minhas Compras > o pedido, você pode conferir a previsão e, se quiser, tentar ajustar o endereço ou o ponto de retirada por lá. Se não conseguir, me chama por aqui que te ajudo no que for possível."
   8. NGK Shopee · carolinemassoca · "Ok obrigada" · "Oii, peço desculpas pela demora 😊 O pedido 2612053X9R5SVB está cancelado na Shopee, então não foi enviado. Se você quer entender o motivo do cancelamento, consulte em Eu > Minhas Compras > o pedido, e se precisar, fale com a Shopee em Eu > Central de Ajuda > Fale com a Shopee. Se o pedido chegou com falha, abra a Devolução/Reembolso no pedido com fotos."
   9. NGK Shopee · lourdesmariacosta672 · "Obrigado" · "Oii, peço desculpas pela demora 😔 A descrição do anúncio diz que as pilhas da imagem são apenas ilustrativas e não menciona a marca Duracell, então a balança acompanha pilhas, mas a marca não é garantida. Se você não ficou satisfeita, pode abrir a Devolução/Reembolso pelo app em Eu > Minhas Compras > o pedido 2612065J4PGJ12 > Devolução/Reembolso, escolher o motivo e anexar fotos. Como o pedido já foi entregue, o cancelamento não é mais possível, então a devolução é o caminho."
   10. Pitibiribas Shopee · jani_amador · "Esse Luizinho também é entregador da shopee. Péssimo atendimento dele. A esposa dele manda mensagens para os clientes com tom de deboche. Od" · "Oi! Tudo bem? Desculpa a demora. Seu pedido 261130NVFDMFKP consta como entregue em 05/12, às 09:29, para o entregador Luizinho, mas não tenho como falar com os entregadores nem ver mais detalhes além do rastreio. Para resolver, abra a Garantia Shopee pelo app em Eu > Central de Ajuda > Fale com a Shopee, informando que o pedido consta como entregue e você não recebeu. A Shopee consegue investigar a entrega por lá 😊"
   Observação: nos exemplos 7–9 a última fala do cliente era "obrigado", mas a pergunta anterior nunca tinha sido respondida (só tinha recebido a promessa), então o robô respondeu a pergunta.
4. Taxa de escala das últimas 24 h: a política entrou às ~23h15 de 13/12 e a Shopee só voltou às ~23h30, então as 24 h completas fecham em 14/12 à noite. No passivo, 11 escaladas em 162 respostas nas 3 lojas (6,8%), todas nos motivos da lista. A medida das 24 h depende de alguém pedir.
Dúvidas ou pendências:
- Nenhuma da T-009. Continuam fora do escopo os passivos antigos de Bild (148), Facilita (44) e Tudo aki (35–41).
