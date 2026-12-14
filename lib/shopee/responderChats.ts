import crypto from "crypto";
import Anthropic from "@anthropic-ai/sdk";
import { supabase } from "@/lib/supabase";
import { enviarTelegram } from "@/lib/telegram";
import { nomeLojaPublico } from "@/lib/shopee/lojas";
import {
  AVISO_PROMESSA,
  contemContatoExterno,
  contemPromessaRetorno,
  decidirAcao,
  decidirResposta,
  ehMensagemPronta,
  FORMATO_RESPOSTA,
  podeReavisar,
  politicaAtendimento,
  PREFIXO_AGUARDANDO,
  PREFIXO_ESCALA,
  rotuloMotivoEscala,
  type Decisao,
} from "@/lib/chat/comum";
import { registrarGravacao } from "@/lib/chat/auditoria";

const BASE_URL_PADRAO = "https://partner.shopeemobile.com";

// Anexado ao contexto na 2ª tentativa, quando a 1ª resposta citou contato externo.
const AVISO_CONTATO =
  "\n\nATENÇÃO: sua resposta anterior citava contato fora da Shopee (WhatsApp, telefone, e-mail, rede social ou link). Isso é PROIBIDO — a Shopee bloqueia a mensagem e pune a loja. Reescreva resolvendo tudo por aqui, pelo chat da Shopee, sem pedir nem oferecer NENHUM contato externo e sem citar número, e-mail ou link.";

// Erro de envio em que a Shopee recusou o CONTEÚDO (contato externo/palavra sensível).
const RE_ERRO_CONTEUDO =
  /sensitive|prohibit|violat|censor|blocked|not allowed|restricted|banned|illegal|contact info/i;

function montarSystem(nomeLoja: string) {
  return `Você é o atendimento da ${nomeLoja} no chat da Shopee, em português do Brasil. Fale como um vendedor humano de verdade: simpático, direto e prestativo.

Você recebe os dados do produto, os pedidos recentes do cliente, exemplos de respostas antigas da loja e a conversa atual completa. O cliente costuma dividir a dúvida em várias mensagens — leia tudo e responda a última dúvida dele. Imagens, figurinhas e cartões que o cliente envia não aparecem para você — responda só pelo texto, sem mencionar anexos; se a dúvida não estiver clara, pergunte como pode ajudar. "Conversar com Vendedor" é o botão do app que abre o chat — trate como um "oi".

COMO ESCREVER (muito importante):
- Curto e natural: normalmente 1 a 3 frases. Uma pessoa real não escreve textão.
- Sem drama e sem CAIXA ALTA pra enfatizar. É PROIBIDO usar palavras como "PRIORIDADE MÁXIMA", "protocolo", "escalado", "responsável", "poder de decisão", "AGORA MESMO". Nunca fale de processos internos da loja com o cliente.
- No máximo 1 emoji. Não repita o nome do cliente, não encha de exclamações.
- Vá direto na informação que resolve, com gentileza. Sem enrolação e sem prometer o que não pode cumprir.

PEDIDOS DO CLIENTE (consultados AGORA na Shopee):
- Você recebe os pedidos recentes deste cliente com a situação atual, prazo limite de envio, transportadora e os últimos eventos do rastreio. Use isso para responder "cadê meu pedido", "já foi enviado?", "quando chega?" de forma CONCRETA: diga a situação e o último evento do rastreio com a data.
- Se a situação é "em preparação" e o prazo limite de envio ainda não passou, diga que está dentro do prazo e quando vence. Se passou, peça desculpa e oriente a acompanhar pelo app; se o cliente não quiser mais esperar, ele pode cancelar pelo app.
- Se a linha do pedido NÃO trouxer "situação AGORA", não afirme envio nem entrega: diga que o andamento aparece no acompanhamento do pedido no app da Shopee.
- A lista pode estar incompleta (só os mais recentes). Se o cliente citar um pedido que não está nela, NUNCA diga que ele "não aparece no sistema" ou que não existe — trate o pedido como válido e oriente pelo app.

${politicaAtendimento("shopee")}

DISPONIBILIDADE / CORES / VARIAÇÕES — regra crítica:
- Você NÃO tem o estoque por cor/variação. Então NUNCA diga que uma cor, tamanho ou variação específica está indisponível — isso costuma ser informação ERRADA.
- Se perguntarem sobre uma cor/variação, responda de forma positiva: as opções disponíveis aparecem nas variações do anúncio, é só selecionar na hora de comprar. (Só diga que está esgotado se o estoque geral do produto for 0.)
- Nunca invente preço, cor, medida ou prazo que não esteja nos dados.

CONTATO FORA DA SHOPEE — regra crítica (a Shopee BLOQUEIA a mensagem e pode punir a loja):
- NUNCA peça nem ofereça WhatsApp, telefone, celular, e-mail, Instagram, Telegram, link ou qualquer contato fora da Shopee. Nada de "me chama no whats", "passa seu número", "manda seu e-mail".
- Todo o atendimento acontece AQUI, pelo chat da Shopee. Se o cliente pedir contato externo ou mandar um número, responda com gentileza que a loja atende só por aqui mesmo, pelo chat, e resolva a dúvida dele por aqui.
- Mesmo que os exemplos antigos da loja ou a conversa tenham pedido contato externo, NÃO repita isso.

${FORMATO_RESPOSTA}`;
}

// Conversa reprocessada (T-009): a regra antiga prometeu retorno e ninguém voltou.
const NOTA_REPROCESSO =
  "ATENÇÃO: a última mensagem da loja nesta conversa foi uma promessa de que a equipe ia responder, e ninguém voltou. Ignore essa promessa: responda AGORA, de forma definitiva, à dúvida ou pedido do cliente que veio antes dela, começando com um pedido de desculpa curto pela demora. sem_pergunta=true só se o cliente não fez nenhuma pergunta nem pedido em toda a conversa.\n\n";

// Enviada quando a Shopee recusa o conteúdo da resposta da IA.
const MSG_RESERVA_SHOPEE =
  "Oi! Pra resolver pelo app: se for algum problema com o produto, abra a Devolução/Reembolso no pedido (Eu > Minhas Compras > o pedido), com fotos; se for dúvida do produto, os detalhes estão na descrição e nas variações do anúncio 😊";

type Token = { accessToken: string; shopId: string };

async function obterToken(lojaId: string): Promise<Token> {
  const { data: token } = await supabase
    .from("marketplace_tokens")
    .select("access_token, shop_id")
    .eq("marketplace", "shopee")
    .eq("status", "ativo")
    .eq("loja_id", lojaId)
    .limit(1)
    .single();
  if (!token?.access_token || !token?.shop_id) {
    throw new Error("Loja Shopee sem token ativo.");
  }
  return { accessToken: token.access_token, shopId: String(token.shop_id) };
}

// Envia e devolve o id da mensagem criada (pra reconhecer depois que foi o robô).
async function enviarMensagem(token: Token, toId: string, texto: string) {
  const partnerId = process.env.SHOPEE_PARTNER_ID!;
  const partnerKey = process.env.SHOPEE_PARTNER_KEY!;
  const baseUrl = process.env.SHOPEE_API_BASE_URL || BASE_URL_PADRAO;
  const path = "/api/v2/sellerchat/send_message";
  const timestamp = Math.floor(Date.now() / 1000);

  const sign = crypto
    .createHmac("sha256", partnerKey)
    .update(`${partnerId}${path}${timestamp}${token.accessToken}${token.shopId}`)
    .digest("hex");

  const url =
    `${baseUrl}${path}` +
    `?partner_id=${partnerId}` +
    `&timestamp=${timestamp}` +
    `&access_token=${encodeURIComponent(token.accessToken)}` +
    `&shop_id=${token.shopId}` +
    `&sign=${sign}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      to_id: Number(toId),
      message_type: "text",
      content: { text: texto },
    }),
  });

  const data = await response.json();
  if (!response.ok || data.error) {
    throw new Error(`Erro send_message: ${data?.error || "-"} | ${data?.message || "-"}`);
  }
  const id = data?.response?.message_id;
  return id ? String(id) : null;
}

// Marca a conversa como lida no Seller Center (best-effort). Usada quando o
// robô fecha sem responder (agradecimento/ok): sem isso ela ficava "não lida"
// e parecia aberta para quem olha o Seller Center.
async function marcarComoLidaShopee(token: Token, conversationId: string, ultimaMsgId: string | null) {
  if (!ultimaMsgId) return;
  try {
    const partnerId = process.env.SHOPEE_PARTNER_ID!;
    const partnerKey = process.env.SHOPEE_PARTNER_KEY!;
    const baseUrl = process.env.SHOPEE_API_BASE_URL || BASE_URL_PADRAO;
    const path = "/api/v2/sellerchat/read_conversation";
    const timestamp = Math.floor(Date.now() / 1000);
    const sign = crypto
      .createHmac("sha256", partnerKey)
      .update(`${partnerId}${path}${timestamp}${token.accessToken}${token.shopId}`)
      .digest("hex");
    const url =
      `${baseUrl}${path}?partner_id=${partnerId}&timestamp=${timestamp}` +
      `&access_token=${encodeURIComponent(token.accessToken)}&shop_id=${token.shopId}&sign=${sign}`;
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversation_id: Number(conversationId), last_read_message_id: ultimaMsgId }),
    });
  } catch {
    // só o selo de não lida
  }
}

// Status do pedido em linguagem de cliente.
const STATUS_PEDIDO: Record<string, string> = {
  UNPAID: "aguardando pagamento",
  READY_TO_SHIP: "pago, em preparação para envio",
  PROCESSED: "em preparação, aguardando a coleta da transportadora",
  RETRY_SHIP: "nova tentativa de envio",
  SHIPPED: "enviado, em transporte",
  TO_CONFIRM_RECEIVE: "entregue, aguardando confirmação do cliente",
  COMPLETED: "concluído (entregue)",
  CANCELLED: "cancelado",
  IN_CANCEL: "cancelamento solicitado",
  TO_RETURN: "em devolução/reembolso",
  INVOICE_PENDING: "aguardando nota fiscal",
};

function dataBr(iso: string | null | undefined) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
const dataHoraBr = (seg: number) =>
  new Date(seg * 1000).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

type PedidoCliente = {
  pedido_externo_id: string | null;
  status: string | null;
  data_pedido: string | null;
  enviado_em: string | null;
  entregue_em: string | null;
  dados_pedido: {
    ship_by_date?: number | string;
    item_list?: {
      item_id?: number;
      item_name?: string;
      model_name?: string;
      model_quantity_purchased?: number;
    }[];
  } | null;
  // preenchidos ao vivo pela Shopee
  statusVivo?: string;
  prazoEnvioVivo?: number;
  transportadora?: string;
  rastreio?: string[];
};

// GET assinado na API da Shopee com o token da loja.
async function chamarShopee(token: Token, path: string, extra: string) {
  const partnerId = process.env.SHOPEE_PARTNER_ID!;
  const partnerKey = process.env.SHOPEE_PARTNER_KEY!;
  const baseUrl = process.env.SHOPEE_API_BASE_URL || BASE_URL_PADRAO;
  const ts = Math.floor(Date.now() / 1000);
  const sign = crypto
    .createHmac("sha256", partnerKey)
    .update(`${partnerId}${path}${ts}${token.accessToken}${token.shopId}`)
    .digest("hex");
  const url =
    `${baseUrl}${path}?partner_id=${partnerId}&timestamp=${ts}` +
    `&access_token=${encodeURIComponent(token.accessToken)}&shop_id=${token.shopId}&sign=${sign}${extra}`;
  const r = await fetch(url, { cache: "no-store" });
  return r.json().catch(() => null);
}

// Pedidos recentes do cliente nesta loja, com status e rastreio consultados
// AGORA na Shopee: é o que permite responder "cadê meu pedido" de verdade em
// vez de "deixa eu confirmar no sistema". Best-effort: se a consulta ao vivo
// falhar, fica o que está no banco (sem afirmar envio/entrega).
async function pedidosDoCliente(token: Token, lojaId: string, clienteNome: string | null) {
  if (!clienteNome) return [] as PedidoCliente[];
  const { data } = await supabase
    .from("pedidos")
    .select("pedido_externo_id, status, data_pedido, enviado_em, entregue_em, dados_pedido")
    .eq("marketplace", "shopee")
    .eq("loja_id", lojaId)
    .eq("cliente_nome", clienteNome)
    .gte("data_pedido", new Date(Date.now() - 90 * 864e5).toISOString())
    .order("data_pedido", { ascending: false })
    .limit(3);
  const pedidos = (data || []) as PedidoCliente[];
  const sns = pedidos.map((p) => p.pedido_externo_id).filter(Boolean) as string[];
  if (sns.length === 0) return pedidos;

  try {
    const det = await chamarShopee(
      token,
      "/api/v2/order/get_order_detail",
      `&order_sn_list=${sns.join(",")}&response_optional_fields=order_status,ship_by_date,package_list,item_list`
    );
    const lista: {
      order_sn: string;
      order_status?: string;
      ship_by_date?: number;
      package_list?: { shipping_carrier?: string }[];
    }[] = det?.response?.order_list || [];
    for (const o of lista) {
      const p = pedidos.find((x) => x.pedido_externo_id === o.order_sn);
      if (!p) continue;
      p.statusVivo = o.order_status;
      p.prazoEnvioVivo = o.ship_by_date;
      p.transportadora = o.package_list?.[0]?.shipping_carrier;
    }
    // Rastreio só dos que já saíram (até 2, pra não estourar o tempo).
    const enviados = pedidos
      .filter((p) => ["SHIPPED", "TO_CONFIRM_RECEIVE", "COMPLETED", "RETRY_SHIP"].includes(p.statusVivo || ""))
      .slice(0, 2);
    for (const p of enviados) {
      const r = await chamarShopee(
        token,
        "/api/v2/logistics/get_tracking_info",
        `&order_sn=${p.pedido_externo_id}`
      );
      const eventos: { update_time?: number; description?: string }[] = r?.response?.tracking_info || [];
      // A Shopee devolve do mais recente pro mais antigo.
      p.rastreio = eventos
        .slice(0, 4)
        .map((e) => `${e.update_time ? dataHoraBr(e.update_time) : "?"}: ${(e.description || "").trim()}`)
        .filter((t) => t.length > 3);
    }
  } catch {
    // fica o que o banco tem
  }
  return pedidos;
}

function pedidosTxt(pedidos: PedidoCliente[]) {
  if (pedidos.length === 0) return "(nenhum pedido deste cliente encontrado na loja nos últimos 90 dias)";
  return pedidos
    .map((p) => {
      const itens = (p.dados_pedido?.item_list || [])
        .map(
          (i) =>
            `${i.model_quantity_purchased ?? 1}x ${i.item_name || "item"}` +
            (i.model_name ? ` (${i.model_name})` : "")
        )
        .join("; ");
      const status = p.statusVivo || null;
      const prazoEnvio = Number(p.prazoEnvioVivo || p.dados_pedido?.ship_by_date || 0);
      const partes = [
        `Pedido ${p.pedido_externo_id} — feito em ${dataBr(p.data_pedido) || "?"}`,
        itens ? `itens: ${itens}` : null,
        status
          ? `situação AGORA na Shopee: ${STATUS_PEDIDO[status] || status}`
          : STATUS_PEDIDO[p.status || ""] && ["CANCELLED", "UNPAID", "IN_CANCEL", "TO_RETURN"].includes(p.status || "")
            ? `situação: ${STATUS_PEDIDO[p.status || ""]}`
            : null,
        prazoEnvio > 0 && !["SHIPPED", "TO_CONFIRM_RECEIVE", "COMPLETED", "CANCELLED"].includes(status || "")
          ? `prazo limite pra loja despachar: ${dataBr(new Date(prazoEnvio * 1000).toISOString())}`
          : null,
        p.transportadora ? `transportadora: ${p.transportadora}` : null,
        !status && p.enviado_em ? `enviado em ${dataBr(p.enviado_em)}` : null,
        !status && p.entregue_em ? `entregue em ${dataBr(p.entregue_em)}` : null,
      ];
      const linha = `- ${partes.filter(Boolean).join(" | ")}`;
      const rastreio = p.rastreio && p.rastreio.length > 0
        ? `\n  rastreio (do mais recente ao mais antigo):\n` + p.rastreio.map((r) => `    • ${r}`).join("\n")
        : "";
      return linha + rastreio;
    })
    .join("\n");
}

export type PropostaChat = {
  conversation_id: string;
  cliente: string | null;
  pergunta: string;
  categoria: string;
  confianca: string;
  acao: "responder" | "escalar" | "silenciar";
  resposta: string;
  motivo?: string;
};

export type ResultadoChat = {
  processados: number;
  enviados: number;
  escalados: number;
  silenciadas?: number;
  foraJanela?: number;
  propostas: PropostaChat[];
  erro?: string;
};

// Janela de mensagem da Shopee: só dá pra escrever se o cliente falou nos
// últimos 7 dias (ou comprou em 30 / tem devolução aberta — a API decide).
export const JANELA_SHOPEE_DIAS = 7;

// Processa conversas pendentes (cliente foi o último a falar). Se enviar=false,
// apenas gera as respostas propostas (sem enviar nem marcar) — modo de revisão.
// reprocessar=true (T-009): em vez das pendentes, pega as conversas que a regra
// antiga deixou "aguardando humano" dentro da janela e dá a resposta final.
export async function responderChatsLote({
  lojaId,
  limite = 10,
  enviar = false,
  autonomo = false,
  reprocessar = false,
  tarefa,
}: {
  lojaId: string;
  limite?: number;
  enviar?: boolean;
  autonomo?: boolean;
  reprocessar?: boolean;
  tarefa?: string;
}): Promise<ResultadoChat> {
  const colunas =
    "conversation_id, to_id, to_name, item_id, ultima_mensagem, latest_message_id, ultimo_tratado_msg_id, escalada, motivo_escala, escalada_em";
  let pendentes: {
    conversation_id: string;
    to_id: string | null;
    to_name: string | null;
    item_id: number | null;
    ultima_mensagem: string | null;
    latest_message_id: string | null;
    ultimo_tratado_msg_id: string | null;
    escalada: boolean | null;
    motivo_escala: string | null;
    escalada_em: string | null;
  }[];
  if (reprocessar) {
    const desde = (Date.now() - JANELA_SHOPEE_DIAS * 864e5) * 1_000_000; // ns
    const { data } = await supabase
      .from("chat_conversas")
      .select(colunas)
      .eq("marketplace", "shopee")
      .eq("loja_id", lojaId)
      .eq("escalada", true)
      .like("motivo_escala", `${PREFIXO_AGUARDANDO}%`)
      .gt("ultima_mensagem_ts", desde)
      .order("ultima_mensagem_ts", { ascending: false })
      .limit(limite);
    pendentes = data || [];
  } else {
    // Busca folgada e filtra aqui: as já tratadas continuam com
    // precisa_resposta=true e, com um limite curto, ocupavam a janela inteira
    // e escondiam as conversas novas.
    const { data: conversas } = await supabase
      .from("chat_conversas")
      .select(colunas)
      .eq("marketplace", "shopee")
      .eq("loja_id", lojaId)
      .eq("precisa_resposta", true)
      .order("ultima_mensagem_ts", { ascending: false })
      .limit(200);

    pendentes = (conversas || [])
      .filter(
        (c) =>
          String(c.ultimo_tratado_msg_id ?? "") !==
          String(c.latest_message_id ?? "")
      )
      .slice(0, limite);
  }

  if (pendentes.length === 0) {
    return { processados: 0, enviados: 0, escalados: 0, silenciadas: 0, propostas: [] };
  }

  const token = await obterToken(lojaId);
  const client = new Anthropic();
  const nomeLoja = await nomeLojaPublico(lojaId); // nome individual da loja

  // Aprendizado: exemplos REAIS de como a loja já respondeu (qualquer produto),
  // para o robô seguir o mesmo tom e as mesmas orientações (envio, devolução…).
  const { data: exemplosRaw } = await supabase
    .from("chat_mensagens")
    .select("texto")
    .eq("loja_id", lojaId)
    .eq("de_loja", true)
    .not("texto", "is", null)
    .neq("texto", "")
    .order("created_timestamp", { ascending: false })
    .limit(150);

  const vistos = new Set<string>();
  const exemplosLoja: string[] = [];
  for (const m of exemplosRaw || []) {
    const t = (m.texto || "").trim();
    // pula saudações curtas/repetidas E os textões dramáticos antigos (>320)
    // pra eles não virarem "modelo" e realimentarem o tom exagerado.
    // …e os que pediam contato fora da Shopee (WhatsApp etc.): viravam
    // "modelo" e o robô repetia — a Shopee bloqueia a resposta.
    if (t.length < 20 || t.length > 320 || vistos.has(t)) continue;
    if (contemContatoExterno(t)) continue;
    // …e as promessas de retorno ("deixa eu confirmar com a equipe e já te
    // retorno"): eram o modelo mais repetido e ninguém retornava.
    if (contemPromessaRetorno(t) || ehMensagemPronta(t)) continue;
    vistos.add(t);
    exemplosLoja.push(t);
    if (exemplosLoja.length >= 30) break;
  }
  const exemplosTxt =
    exemplosLoja.length > 0
      ? exemplosLoja.map((t) => `- ${t}`).join("\n")
      : "(sem exemplos)";

  // Prompt FIXO por loja (instruções + exemplos): idêntico em todas as conversas
  // desta rodada -> marcado para CACHE (paga ~10% nas repetições em vez de 100%).
  const system =
    montarSystem(nomeLoja) +
    `\n\n=== COMO A ${nomeLoja.toUpperCase()} JÁ RESPONDEU (exemplos reais — siga o mesmo tom e orientações) ===\n${exemplosTxt}`;

  let enviados = 0;
  let escalados = 0;
  let foraJanela = 0;
  let silenciadas = 0;
  let erroEnvio: string | undefined;
  const propostas: PropostaChat[] = [];

  // Grava o estado da conversa; falha de gravação NÃO pode passar em silêncio
  // (a conversa continuaria pendente e o robô responderia de novo).
  // Corrida com o sync (caso real 14/12, Pitibiribas): o cliente clica em
  // "Conversar com Vendedor" e manda a pergunta segundos depois; o robô lê a
  // conversa no meio, trata a 1ª mensagem e, ao gravar precisa_resposta=false,
  // apagava a pergunta que o sync acabara de registrar — a conversa ficava
  // parada para sempre. Agora "não precisa resposta" só é gravado se a última
  // mensagem ainda é a que o robô leu; senão a conversa volta na próxima rodada.
  async function marcar(
    c: { conversation_id: string; latest_message_id: string | null },
    campos: Record<string, unknown>
  ) {
    const { precisa_resposta, ultimo_remetente, ...resto } = campos;
    const limpa = precisa_resposta === false;
    const { error } = await supabase
      .from("chat_conversas")
      .update(limpa ? resto : campos)
      .eq("marketplace", "shopee")
      .eq("conversation_id", c.conversation_id);
    if (error) erroEnvio = `gravar conversa: ${error.message}`;
    if (!limpa) return;
    let q = supabase
      .from("chat_conversas")
      .update({ precisa_resposta: false, ...(ultimo_remetente !== undefined ? { ultimo_remetente } : {}) })
      .eq("marketplace", "shopee")
      .eq("conversation_id", c.conversation_id);
    q = c.latest_message_id ? q.eq("latest_message_id", c.latest_message_id) : q.is("latest_message_id", null);
    const { error: e2 } = await q;
    if (e2) erroEnvio = `gravar conversa: ${e2.message}`;
  }

  for (const c of pendentes) {
    const pedidos = await pedidosDoCliente(token, lojaId, c.to_name);

    // item_id da conversa; se não houver, infere pelo pedido recente do cliente.
    let itemId: number | null = c.item_id ?? null;
    if (!itemId) {
      const primeiro = pedidos[0]?.dados_pedido?.item_list?.[0]?.item_id;
      if (primeiro) itemId = Number(primeiro);
    }

    // Produto da conversa
    let produtoTxt = "Produto não identificado.";
    let nomeProduto = "Produto";
    if (itemId) {
      const { data: prod } = await supabase
        .from("produtos")
        .select("nome, descricao, preco, estoque")
        .eq("item_id", itemId)
        .maybeSingle();
      if (prod) {
        nomeProduto = prod.nome || "Produto";
        produtoTxt =
          `Nome: ${prod.nome}\nPreço: ${prod.preco}\nEstoque: ${prod.estoque}\n` +
          `Descrição: ${(prod.descricao || "(sem descrição)").slice(0, 1500)}`;
      }
    }

    // Respostas anteriores da loja para este produto
    let historicoTxt = "(sem histórico)";
    if (itemId) {
      const { data: msgs } = await supabase
        .from("chat_mensagens")
        .select("de_loja, texto, created_timestamp")
        .eq("loja_id", lojaId)
        .eq("item_id", itemId)
        .not("texto", "is", null)
        .order("created_timestamp", { ascending: false })
        .limit(16);
      if (msgs && msgs.length > 0) {
        historicoTxt = msgs
          .reverse()
          .filter(
            (m) =>
              m.texto &&
              !(
                m.de_loja &&
                (contemContatoExterno(m.texto) ||
                  contemPromessaRetorno(m.texto) ||
                  ehMensagemPronta(m.texto))
              )
          )
          .map((m) => `${m.de_loja ? "Loja" : "Cliente"}: ${m.texto}`)
          .join("\n");
      }
    }

    // Conversa COMPLETA (do início ao fim) — o cliente costuma quebrar a
    // dúvida em várias mensagens; o robô precisa de todo o contexto.
    const { data: thread } = await supabase
      .from("chat_mensagens")
      .select("de_loja, texto, created_timestamp")
      .eq("conversation_id", c.conversation_id)
      .order("created_timestamp", { ascending: false })
      .limit(40);

    // Só mensagens com texto. Anexos (imagem/figurinha/cartão) ficam de fora
    // do contexto: quando entravam marcados, a IA respondia "vi que você mandou
    // uma imagem, mas não consigo abrir" em 81 respostas em 4 dias. Cliente que
    // só mandou anexo cai no caminho "sem texto" (pede detalhes).
    const mensagensOrdenadas = (thread || [])
      .slice()
      .reverse()
      .filter((m) => (m.texto || "").trim())
      .map((m) => ({
        de_loja: m.de_loja,
        anexo: false,
        texto: (m.texto || "").trim(),
      }));
    const conversaTxt =
      mensagensOrdenadas.length > 0
        ? mensagensOrdenadas
            .map((m) => `${m.de_loja ? "Loja" : "Cliente"}: ${m.texto}`)
            .join("\n")
        : "(sem mensagens de texto)";

    // Pergunta = última mensagem do cliente (para exibição/notificação).
    const ultimaDoCliente = [...mensagensOrdenadas]
      .reverse()
      .find((m) => !m.de_loja && !m.anexo);
    const pergunta = ultimaDoCliente?.texto || c.ultima_mensagem || "";

    let decisao: Decisao | null = null;
    let bloqueadaPorContato = false;

    let temTextoCliente = mensagensOrdenadas.some((m) => !m.de_loja && !m.anexo);
    // O texto do cliente às vezes só vem no resumo da conversa (ultima_mensagem)
    // e não nas mensagens sincronizadas (ex.: foto com legenda). Usa o resumo
    // antes de tratar como anexo mudo.
    let conversaComFallback = conversaTxt;
    if (!temTextoCliente && (c.ultima_mensagem || "").trim()) {
      conversaComFallback = `${conversaTxt}\nCliente: ${c.ultima_mensagem}`;
      temTextoCliente = true;
    }

    if (temTextoCliente) {
      const contexto =
        `=== PRODUTO ===\n${produtoTxt}\n\n` +
        `=== PEDIDOS RECENTES DESTE CLIENTE NA LOJA ===\n${pedidosTxt(pedidos)}\n\n` +
        `=== RESPOSTAS ANTERIORES DA LOJA NESTE PRODUTO ===\n${historicoTxt}\n\n` +
        `=== CONVERSA ATUAL COM ESTE CLIENTE (do início ao fim) ===\n${conversaComFallback}\n\n` +
        (reprocessar ? NOTA_REPROCESSO : "") +
        `Responda à(s) última(s) mensagem(ns) do cliente, considerando TODA a conversa acima.`;
      const pedir = (ctx: string) =>
        decidirResposta(client, { system, contexto: ctx, lojaId, marketplace: "shopee" });

      try {
        decisao = await pedir(contexto);
        // Guarda: resposta com contato fora da Shopee (WhatsApp, telefone,
        // e-mail, link) é bloqueada no envio e pode punir a loja. Pede UMA
        // reescrita; se insistir, vai a mensagem padrão "atendemos só por aqui".
        if (decisao?.resposta && contemContatoExterno(decisao.resposta)) {
          decisao = await pedir(contexto + AVISO_CONTATO);
          if (decisao?.resposta && contemContatoExterno(decisao.resposta)) {
            bloqueadaPorContato = true;
            decisao = { ...decisao, precisa_humano: false, resposta: "" };
          }
        }
        // Guarda: promessa de retorno ("a equipe vai responder") é proibida
        // desde a T-009. Pede UMA reescrita; se insistir, não envia.
        if (!bloqueadaPorContato && decisao?.resposta && contemPromessaRetorno(decisao.resposta)) {
          decisao = await pedir(contexto + AVISO_PROMESSA);
          if (decisao?.resposta && contemContatoExterno(decisao.resposta)) {
            bloqueadaPorContato = true;
            decisao = { ...decisao, precisa_humano: false, resposta: "" };
          }
        }
      } catch (e) {
        // Falha transitória da IA (sobrecarga/rate limit/rede): NÃO derruba o
        // lote inteiro nem marca a conversa. Pula esta e tenta de novo na
        // próxima rodada — mas REGISTRA o motivo (erro engolido esconde robô
        // parado; o vigia avisa se a fila envelhecer).
        erroEnvio = `IA: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300);
        continue;
      }
    }

    const resposta = decisao?.resposta || "";
    const categoria = temTextoCliente ? decisao?.categoria || "outro" : "anexo";
    const confianca = decisao?.confianca || "baixa";
    const ultimaDaLoja = [...mensagensOrdenadas].reverse().find((m) => m.de_loja);

    const acao = decidirAcao({
      decisao,
      autonomo,
      temTextoCliente,
      bloqueadaPorContato,
      ultimaMsgLoja: ultimaDaLoja?.texto || "",
    });
    const textoAcao = acao.tipo === "responder" || acao.tipo === "escalar" ? acao.texto : "";
    const motivoAcao = acao.tipo === "escalar" || acao.tipo === "humano" ? acao.motivo : undefined;

    propostas.push({
      conversation_id: c.conversation_id,
      cliente: c.to_name,
      pergunta: pergunta || "(sem texto — anexo/imagem)",
      categoria,
      confianca,
      acao: acao.tipo === "responder" ? "responder" : acao.tipo === "silenciar" ? "silenciar" : "escalar",
      resposta: acao.tipo === "humano" ? resposta : textoAcao,
      motivo: motivoAcao,
    });

    if (!enviar) continue; // modo revisão: não envia nem marca

    const agora = new Date().toISOString();
    const cabecalho =
      `Loja: ${nomeLoja}\n` +
      `Cliente: ${c.to_name || "-"}\n` +
      `Produto: ${nomeProduto}\n` +
      `Assunto: ${categoria} (confiança ${confianca})\n\n` +
      `Cliente disse:\n"${pergunta || "(enviou um anexo/imagem)"}"`;
    // Auditoria (só quando roda por tarefa da fila): cada envio e cada
    // conversa resolvida sem envio, com a resposta da plataforma.
    const auditar = (acaoLog: string, ok: boolean, texto: string | null, motivo?: string | null, resp?: unknown) =>
      tarefa
        ? registrarGravacao({
            tarefa,
            marketplace: "shopee",
            loja_id: lojaId,
            alvo: c.conversation_id,
            acao: acaoLog,
            texto,
            motivo: motivo ?? null,
            ok,
            resposta: { cliente: c.to_name, pergunta, categoria, ...(resp && typeof resp === "object" ? resp : { retorno: resp ?? null }) },
          })
        : Promise.resolve();

    try {
      if (acao.tipo === "silenciar") {
        // Agradecimento/ok/figurinha: não responde nem escala.
        await marcar(c, {
          ultimo_tratado_msg_id: c.latest_message_id,
          precisa_resposta: false,
          escalada: false,
          motivo_escala: null,
          categoria,
          confianca,
        });
        silenciadas++;
        await marcarComoLidaShopee(token, c.conversation_id, c.latest_message_id);
        await auditar("resolvida_sem_envio", true, null, "sem_pergunta");
      } else if (acao.tipo === "humano") {
        // Não envia nada: modo aprovação ou a IA não conseguiu responder.
        const avisar = !c.escalada || podeReavisar(c.escalada_em);
        await marcar(c, {
          ultimo_tratado_msg_id: c.latest_message_id,
          escalada: true,
          motivo_escala: `${PREFIXO_ESCALA}: ${acao.motivo}`,
          categoria,
          confianca,
          resposta_ia: resposta,
          ...(avisar ? { escalada_em: agora } : {}),
        });

        if (avisar) {
          // Se houver sugestão, oferece aprovar com 1 toque.
          const botoes = resposta
            ? [
                [
                  {
                    text: "✅ Aprovar e enviar a sugestão",
                    callback_data: `ap:${c.conversation_id}`,
                  },
                ],
                [
                  {
                    text: "✏️ Eu respondo",
                    callback_data: `rj:${c.conversation_id}`,
                  },
                ],
              ]
            : undefined;

          await enviarTelegram(
            `🔔 Chat para você responder (${rotuloMotivoEscala(`${PREFIXO_ESCALA}: ${acao.motivo}`)})\n\n` +
              `${cabecalho}\n\n` +
              `Sugestão da IA:\n${resposta || "(sem sugestão)"}`,
            botoes
          );
        }

        escalados++;
        await auditar("escalada_sem_envio", true, null, acao.motivo);
      } else {
        const msgId = acao.texto ? await enviarMensagem(token, String(c.to_id), acao.texto) : null;
        const base = {
          ultimo_tratado_msg_id: c.latest_message_id,
          precisa_resposta: false,
          ultimo_remetente: "loja",
          categoria,
          confianca,
          ...(acao.texto ? { resposta_ia: acao.texto, respondida_em: agora, robo_msg_id: msgId } : {}),
        };
        if (acao.texto) enviados++;

        if (acao.tipo === "escalar") {
          // Desconto, frete pela loja, NF reemitida ou ameaça jurídica: o
          // cliente JÁ recebeu uma resposta útil e definitiva; o caso fica na
          // tela Atendimento Pendente para você decidir.
          const avisar = !c.escalada || podeReavisar(c.escalada_em);
          const motivo = `${PREFIXO_ESCALA}: ${acao.motivo}`;
          await marcar(c, {
            ...base,
            escalada: true,
            motivo_escala: motivo,
            ...(avisar ? { escalada_em: agora } : {}),
          });
          if (avisar) {
            await enviarTelegram(
              `🟡 Caso para você decidir — ${rotuloMotivoEscala(motivo)}\n\n${cabecalho}\n\n` +
                (acao.texto ? `O robô já respondeu:\n"${acao.texto}"\n\n` : "") +
                `Decida pelo chat da Shopee ou em Atendimento.`
            );
          }
          escalados++;
        } else {
          // Resposta que resolve: sai da tela Atendimento Pendente.
          await marcar(c, { ...base, escalada: false, motivo_escala: null });
        }
        await auditar(acao.tipo === "escalar" ? "escalada_enviada" : "enviada", true, acao.texto || null, motivoAcao, { message_id: msgId });
      }
    } catch (e) {
      // falha no envio: registra o motivo (antes era engolido).
      const msg = e instanceof Error ? e.message : String(e);
      erroEnvio = msg;
      // Shopee recusou o CONTEÚDO (contato externo/palavra sensível): reenviar
      // o mesmo texto não resolve. Manda a orientação neutra no lugar, marca
      // como tratada e avisa — antes ficava em loop regenerando a cada rodada.
      if (RE_ERRO_CONTEUDO.test(msg)) {
        let reserva: Record<string, unknown> | null = null;
        try {
          const id = await enviarMensagem(token, String(c.to_id), MSG_RESERVA_SHOPEE);
          reserva = { precisa_resposta: false, ultimo_remetente: "loja", respondida_em: agora, robo_msg_id: id, resposta_ia: MSG_RESERVA_SHOPEE };
          enviados++;
        } catch {
          // nem a orientação passou: fica pendente pra você (o Telegram abaixo avisa)
        }
        await marcar(c, {
          ultimo_tratado_msg_id: c.latest_message_id,
          escalada: true,
          escalada_em: agora,
          motivo_escala: `${PREFIXO_ESCALA}: bloqueado_shopee`,
          categoria,
          confianca,
          ...(reserva || { resposta_ia: textoAcao || resposta }),
        });
        await enviarTelegram(
          `🚫 Shopee bloqueou a resposta do robô\n\n` +
            `Loja: ${nomeLoja}\n` +
            `Cliente: ${c.to_name || "-"}\n` +
            `Produto: ${nomeProduto}\n` +
            `Motivo: ${msg.slice(0, 200)}\n\n` +
            `Cliente disse:\n"${pergunta}"\n\n` +
            (reserva ? `Foi enviada a orientação padrão no lugar.` : `Responda por aqui, pelo chat da Shopee, sem contato externo.`)
        );
        escalados++;
        await auditar("bloqueada_shopee", false, reserva ? MSG_RESERVA_SHOPEE : null, "bloqueado_shopee", { erro: msg.slice(0, 300) });
        continue;
      }
      // Fora da janela de mensagem da Shopee (só dá pra responder se o cliente
      // falou nos últimos 7 dias / comprou em 30 dias / tem devolução aberta):
      // nem manualmente dá. Marca como resolvida sem envio (sai da tela).
      if (/forbidden|only message the buyer/i.test(msg)) {
        await marcar(c, {
          ultimo_tratado_msg_id: c.latest_message_id,
          precisa_resposta: false,
          escalada: false,
          motivo_escala: "fora_janela_shopee",
          categoria,
          confianca,
        });
        foraJanela++;
        await auditar("fora_janela", false, null, "fora_janela", { erro: msg.slice(0, 300) });
        continue;
      }
      await auditar("erro", false, textoAcao || null, motivoAcao, { erro: msg.slice(0, 300) });
      // outros erros (token/rede/transitório): deixa pendente pra próxima rodada.
      // Chave/token recusados: as próximas também vão falhar — para o lote
      // (não gasta IA à toa) e tenta de novo na próxima rodada.
      if (/partner_key|access_token|invalid_acceess_token|error_auth|error_permission/i.test(msg)) break;
    }
  }

  return {
    processados: pendentes.length,
    enviados,
    escalados,
    silenciadas,
    foraJanela,
    propostas,
    erro: erroEnvio,
  };
}
