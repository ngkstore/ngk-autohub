import Anthropic from "@anthropic-ai/sdk";
import { registrarUsoIA } from "@/lib/uso";
import { MODELO_IA, ESFORCO_IA } from "@/lib/ia";

// Regras compartilhadas pelos robôs de chat (Shopee e TikTok Shop).

const MODELO = MODELO_IA;

// Contato fora da plataforma (WhatsApp, telefone, e-mail, redes sociais, links).
// A Shopee BLOQUEIA a mensagem no envio e pode penalizar a loja — então isso
// nunca pode sair do robô: nem como exemplo pra IA, nem na resposta final.
// O telefone exige estar "solto" (sem letra/dígito colado): código de rastreio
// (BR2667547517493) e número de pedido do TikTok (18 dígitos) batiam no padrão
// antigo, a resposta era barrada e a conversa ia pra você sem sugestão.
const RE_CONTATO_EXTERNO =
  /whats|wpp|\bzap\b|zapzap|telegram|instagram|\binsta\b|facebook|messenger|e-?mail|https?:\/\/|www\.|\.com\b|\.br\b|(?<![\dA-Za-z])\(?\d{2}\)?\s?9?\s?\d{4}[-.\s]?\d{4}(?![\dA-Za-z])|fora da (shopee|plataforma|tiktok)|por fora|(meu|seu|teu) n[uú]mero(?! (do|de|da) (pedido|rastreio|rastreamento|protocolo|nota|compra))|n[uú]mero (de|do) (telefone|celular|contato|whats)|me liga|te ligo|ligar pra/i;

export function contemContatoExterno(texto: string | null | undefined) {
  return RE_CONTATO_EXTERNO.test(texto || "");
}

// Promessa de retorno ("já te retorno", "vou verificar com a equipe"…). O robô
// NÃO consegue voltar depois e, desde a T-009 (13/12/2026), a loja também não
// promete retorno: toda resposta é definitiva. Promessa na resposta da IA = pede
// reescrita; se insistir, não envia.
const RE_PROMESSA =
  /te retorno|retorno (com|pra|para|em|assim)|volto (com|a falar|pra|para|em|aqui|j[aá])|deixa eu (confirmar|verificar|conferir|checar|trazer|ver|consultar)|vou (verificar|confirmar|conferir|checar|consultar|averiguar|trazer|acionar|chamar|pedir pra)|te aviso|te dou (um )?retorno|assim que (eu )?(tiver|souber|conseguir)|em (poucos|alguns) minutos|j[aá] te (passo|respondo|falo)|te (respondemos|retornamos|avisamos|chamamos)|(retornaremos|responderemos|entraremos em contato)|(algu[eé]m|equipe|time|atendente)[^.!?]{0,40}(vai|ir[aá]) (te )?(responder|retornar|olhar|verificar|analisar|conferir)|(j[aá] )?(est[aá]|fica|segue) com (a )?(nossa )?equipe|deixei (seu caso|registrado|marcado|anotado)|caso (j[aá] )?(est[aá] )?(marcado|registrado|anotado)/i;

// Termina perguntando algo ao cliente? (ignora emoji e o "tá?/ok?" de cortesia)
function terminaEmPergunta(texto: string) {
  const semCortesia = texto
    .trim()
    .replace(/[\s\p{Extended_Pictographic}️]+$/u, "")
    .replace(/,?\s*(t[aá]|ok|certo|combinado|beleza|viu|pode ser)\s*\?$/i, "");
  return /\?$/.test(semCortesia);
}

export function contemPromessaRetorno(texto: string | null | undefined) {
  const t = (texto || "").trim();
  if (!RE_PROMESSA.test(t)) return false;
  // "Deixa eu confirmar: você quer a boneca ou o carrinho?" é pergunta de
  // esclarecimento (o cliente responde e a conversa segue), não promessa.
  return !terminaEmPergunta(t);
}

// Anexado ao contexto na 2ª tentativa, quando a 1ª resposta prometeu retorno.
export const AVISO_PROMESSA =
  "\n\nATENÇÃO: sua resposta anterior prometia retorno da equipe (\"alguém vai olhar/responder\", \"te retornamos\", \"seu caso está com a equipe\"). Isso é PROIBIDO: ninguém vai voltar nesta conversa. Reescreva com uma resposta DEFINITIVA, dizendo o que o cliente faz agora para resolver.";

// Cliente mandou só imagem/anexo, sem texto.
export const MSG_PEDIR_DETALHES =
  "Oi! 😊 Recebi sua mensagem. Pode me contar com mais detalhes como posso te ajudar?";

// Cliente mandou anexo de novo depois de já termos pedido detalhes.
export const MSG_ANEXO_ORIENTA =
  "Recebi! Se for algum problema com o produto, o caminho é abrir a Devolução/Reembolso no pedido, pelo app, anexando essas fotos — a solicitação chega pra loja aprovar por lá. Se for outra dúvida, é só me escrever aqui 😊";

// Cliente pediu contato fora da plataforma (ou a IA insistiu em oferecer).
export const MSG_SO_CHAT =
  "Nosso atendimento é só por aqui, pelo chat do app, tá? 😊 Me conta a sua dúvida que eu te ajudo por aqui mesmo.";

// Política de atendimento (T-009, 13/12/2026): o robô RESOLVE e não promete
// retorno. Igual nas duas plataformas; muda só o caminho no app.
export function politicaAtendimento(plataforma: "shopee" | "tiktok") {
  const p =
    plataforma === "shopee"
      ? {
          nome: "Shopee",
          devolucao: "Eu > Minhas Compras > o pedido > Devolução/Reembolso, escolher o motivo e anexar fotos",
          cancelar: "Eu > Minhas Compras > o pedido > Cancelar pedido",
          suporte: "Garantia Shopee / suporte da Shopee pelo app (Eu > Central de Ajuda > Fale com a Shopee)",
          nf: "a nota fiscal é enviada pela Shopee e fica disponível nos detalhes do pedido no app",
        }
      : {
          nome: "TikTok Shop",
          devolucao: "Pedidos > o pedido > Devolver/Reembolsar, escolher o motivo e anexar fotos",
          cancelar: "Pedidos > o pedido > Cancelar",
          suporte: "Suporte do TikTok Shop pelo app (Perfil > Suporte ao cliente > Fale conosco)",
          nf: "a nota fiscal fica disponível nos detalhes do pedido no app do TikTok Shop",
        };
  return `POLÍTICA DE ATENDIMENTO — você RESOLVE sozinho (regra crítica):
- Você NÃO consegue voltar depois e ninguém da loja vai voltar nesta conversa. Cada resposta sua é DEFINITIVA: diga o que o cliente faz AGORA para resolver.
- PROIBIDO: "alguém da equipe vai olhar/responder", "já deixei seu caso marcado", "seu caso está com a equipe", "te retornamos", "vou verificar", qualquer prazo de retorno. Se faltar um dado, PERGUNTE ao cliente (ex.: qual o pedido).

O QUE RESPONDER EM CADA CASO:
- Devolução, reembolso, defeito, quebrado, não funciona, item errado ou faltando, "consta entregue e não recebi": abrir Devolução/Reembolso pelo app (${p.devolucao}); a ${p.nome} analisa e a loja aprova por lá.
- Peça avulsa (tampa, torneira, peça que faltou ou quebrou) ou "quero ficar com o produto e receber só a peça": a loja não envia peça avulsa. Oriente abrir Devolução/Reembolso pelo app — dá para pedir reembolso parcial lá, com fotos.
- Cancelamento: enquanto o pedido está em preparação, o próprio cliente cancela pelo app (${p.cancelar}). Se já foi enviado, recusar a entrega ou abrir a devolução quando chegar.
- Troca de cor, modelo, tamanho ou voltagem depois de pago: a loja não faz troca. Se ainda está em preparação, cancelar pelo app e comprar a variação certa; se já foi enviado, recusar a entrega ou devolver e comprar a certa.
- Envio, prazo, atraso, extravio, rastreio parado: diga a situação real do pedido quando você tiver o dado. Se passou do prazo ou o rastreio parou, oriente a ${p.suporte}.
- Pagamento ou reembolso que não caiu, cobrança errada: quem processa pagamento e estorno é a própria ${p.nome}, não a loja. Oriente conferir no pedido e falar com o ${p.suporte}.
- Climatizador (garantia, defeito depois de usar): a garantia é direto com a fábrica (OTMO), pelo manual/etiqueta do produto. Se chegou com defeito ou quebrado, também pode abrir Devolução/Reembolso pelo app.
- Nota fiscal: ${p.nf}. Se o cliente insistir que precisa de outra nota (reemitida/corrigida), marque precisa_humano=true com motivo_escala="nf_reemitir" e diga que a nota será reenviada pelo pedido.
- Outros canais (Mercado Livre, outra loja): responda direto, por aqui, sem passar contato.
- Parceria, afiliado, criador, influenciador, live, amostra: responda com simpatia que parcerias são tratadas pelo canal de afiliados da ${p.nome} (no app de criadores/afiliados, procurando a nossa loja). Não escale e não passe contato.
- Pergunta de produto: responda com a descrição e os atributos do anúncio. Se o dado não estiver lá, responda com o que se sabe e sugira conferir a descrição, as fotos e as variações do anúncio. Nunca invente o dado e nunca prometa que alguém vai confirmar.

MENSAGEM SEM PERGUNTA — encerramento curto:
- Se as últimas mensagens do cliente (depois da última resposta da loja) são só agradecimento, "ok", "tá bom", "beleza", emoji, figurinha, "mensagem apagada" ou despedida, sem nenhuma pergunta ou pedido: sem_pergunta=true, precisa_humano=false e resposta = uma frase curta e simpática de encerramento (ex.: "Por nada! Qualquer coisa é só chamar por aqui 😊"). A última mensagem da conversa é sempre da loja.

QUANDO ESCALAR (precisa_humano=true) — SÓ nestes casos, com motivo_escala:
- "desconto": pede desconto, cupom especial ou negociação de preço.
- "frete_loja": quer que a loja pague o frete (devolução, reenvio, envio de peça).
- "nf_reemitir": insiste em nota fiscal reemitida ou corrigida.
- "juridico": ameaça processo, Procon, Reclame Aqui, advogado.
Mesmo escalando, a resposta é DEFINITIVA e útil (o que ele já pode fazer agora pelo app), nunca "alguém da equipe vai responder". Em qualquer outro caso: precisa_humano=false e motivo_escala="nenhum".`;
}

export type MotivoEscala = "desconto" | "frete_loja" | "nf_reemitir" | "juridico";
const MOTIVOS_ESCALA: MotivoEscala[] = ["desconto", "frete_loja", "nf_reemitir", "juridico"];

export const ROTULO_MOTIVO: Record<string, string> = {
  desconto: "Pediu desconto/negociação",
  frete_loja: "Quer que a loja pague o frete",
  nf_reemitir: "Pediu nota fiscal reemitida (UpSeller)",
  juridico: "Ameaça jurídica / Procon / Reclame Aqui",
  contato_externo: "IA insistiu em contato fora da plataforma",
  bloqueado_shopee: "Shopee bloqueou a resposta",
  ia_sem_resposta: "IA não conseguiu responder",
  promessa: "IA insistiu em prometer retorno",
  confianca_baixa: "Confiança baixa (modo aprovação)",
  repetida: "Resposta repetida (modo aprovação)",
  anexo: "Só anexo (modo aprovação)",
};

// Motivo da escala gravado em chat_conversas.motivo_escala: "escala: <motivo>".
export const PREFIXO_ESCALA = "escala";

export function rotuloMotivoEscala(motivo: string | null | undefined) {
  const m = (motivo || "").trim();
  if (!m) return "Sem motivo registrado";
  if (m.startsWith(`${PREFIXO_ESCALA}:`)) {
    const k = m.slice(PREFIXO_ESCALA.length + 1).trim();
    return ROTULO_MOTIVO[k] || k;
  }
  if (m.startsWith(PREFIXO_AGUARDANDO)) return `Regra antiga: robô prometeu retorno (${m.slice(PREFIXO_AGUARDANDO.length + 1).trim() || "-"})`;
  return m;
}

export type Decisao = {
  categoria: string;
  confianca: string;
  precisa_humano: boolean;
  motivo_escala?: string;
  sem_pergunta?: boolean;
  resposta: string;
};

const ESQUEMA_DECISAO = {
  type: "object",
  properties: {
    categoria: {
      type: "string",
      enum: ["produto", "envio_prazo", "pagamento", "devolucao_reembolso", "defeito", "outro"],
    },
    confianca: { type: "string", enum: ["alta", "baixa"] },
    sem_pergunta: { type: "boolean" },
    precisa_humano: { type: "boolean" },
    motivo_escala: { type: "string", enum: ["nenhum", ...MOTIVOS_ESCALA] },
    resposta: { type: "string" },
  },
  required: ["categoria", "confianca", "sem_pergunta", "precisa_humano", "motivo_escala", "resposta"],
  additionalProperties: false,
};

export const FORMATO_RESPOSTA = `Categorias: "produto" | "envio_prazo" | "pagamento" | "devolucao_reembolso" | "defeito" | "outro".

Responda em JSON com os campos: categoria, confianca ("alta" ou "baixa"), sem_pergunta (true/false), precisa_humano (true/false), motivo_escala ("nenhum" | "desconto" | "frete_loja" | "nf_reemitir" | "juridico") e resposta (o texto que vai para o cliente; nunca vazio).`;

// Pede a decisão à IA. Saída estruturada (JSON garantido pelo schema): antes o
// JSON vinha em texto livre e, quando quebrava, o cliente recebia o "pode me
// contar com mais detalhes?" mesmo tendo feito uma pergunta clara.
// Lança em falha da API (quem chama decide se tenta de novo na próxima rodada).
export async function decidirResposta(
  client: Anthropic,
  {
    system,
    contexto,
    lojaId,
    marketplace,
  }: { system: string; contexto: string; lojaId: string; marketplace: string }
): Promise<Decisao | null> {
  const pedido = {
    model: MODELO,
    max_tokens: 2048, // inclui o raciocínio do Haiku 5.5 (esforço baixo)
    // system (fixo por loja: instruções + exemplos) marcado para CACHE de prompt.
    system: [{ type: "text" as const, text: system, cache_control: { type: "ephemeral" as const } }],
    messages: [{ role: "user" as const, content: contexto }],
  };

  let r: Anthropic.Message;
  try {
    r = await client.messages.create({
      ...pedido,
      output_config: { effort: ESFORCO_IA, format: { type: "json_schema", schema: ESQUEMA_DECISAO } },
    });
  } catch (e) {
    // Se a API recusar o formato estruturado, o robô não pode parar por isso:
    // cai pro JSON em texto livre (como era antes).
    if (!(e instanceof Anthropic.BadRequestError)) throw e;
    r = await client.messages.create({
      ...pedido,
      messages: [
        {
          role: "user",
          content: `${contexto}\n\nResponda APENAS com um JSON válido, sem nenhum texto fora dele: {"categoria":"...","confianca":"alta|baixa","sem_pergunta":true|false,"precisa_humano":true|false,"motivo_escala":"nenhum|desconto|frete_loja|nf_reemitir|juridico","resposta":"..."}`,
        },
      ],
    });
  }
  // Mede o consumo (base de cobrança por conta). Best-effort.
  await registrarUsoIA({ lojaId, tipo: "chat", modelo: MODELO, marketplace, usage: r.usage });

  if (r.stop_reason === "refusal" || r.stop_reason === "max_tokens") return null;
  const bloco = r.content.find((b) => b.type === "text");
  const txt = bloco && "text" in bloco ? bloco.text.trim() : "";
  // Extrai o objeto JSON mesmo que venha texto em volta.
  const inicio = txt.indexOf("{");
  const fim = txt.lastIndexOf("}");
  if (inicio === -1 || fim === -1) return null;
  try {
    return JSON.parse(txt.slice(inicio, fim + 1)) as Decisao;
  } catch {
    return null;
  }
}

// Textos prontos antigos (regra de prometer retorno, até 13/12/2026): continuam
// reconhecidos para não virarem "exemplo de como a loja responde" no prompt.
const PRONTAS_LEGADO = [
  "Vou pedir pra alguém da nossa equipe olhar seu caso com atenção e te respondemos por aqui mesmo, tá? 🙏",
  "Seu caso já está com a nossa equipe, tá? Assim que a gente tiver a resposta, te chamamos por aqui mesmo 🙏",
  "Estamos acompanhando seu caso por aqui. Assim que a equipe concluir a análise, a resposta chega neste chat 🙏",
  "Não esquecemos de você! Seu caso segue com a equipe e a resposta vem por aqui mesmo 🙏",
  "Recebi o que você enviou! Vou pedir pra alguém da nossa equipe olhar e te respondemos por aqui 🙏",
  "Recebido! Alguém da nossa equipe vai olhar o que você mandou e te responde por aqui 🙏",
];

const diferenteDaUltima = (opcoes: string[], ultima: string) =>
  opcoes.find((o) => o !== ultima.trim()) ?? opcoes[0];

// Encerramento: a ÚLTIMA mensagem da conversa é sempre da loja (encerra a
// conversa e conta na taxa de resposta da plataforma — pedido do Gabriel, 14/12).
// Usado quando o cliente só agradece/diz ok e quando a IA repetiria a loja.
const MSGS_ENCERRAMENTO = [
  "Por nada! Qualquer coisa é só chamar por aqui 😊",
  "Estou por aqui! Se precisar de mais alguma coisa, é só chamar 😊",
  "Qualquer coisa é só falar por aqui, tá? 😊",
  "Combinado! Conte com a gente por aqui 😊",
];
const encerramento = (ultima: string) => diferenteDaUltima(MSGS_ENCERRAMENTO, ultima);


const PRONTAS = new Set([
  ...PRONTAS_LEGADO,
  MSG_PEDIR_DETALHES,
  MSG_ANEXO_ORIENTA,
  MSG_SO_CHAT,
  ...MSGS_ENCERRAMENTO,
]);

export function ehMensagemPronta(texto: string | null | undefined) {
  return PRONTAS.has((texto || "").trim());
}

export type Acao =
  // resposta que resolve: envia e encerra
  | { tipo: "responder"; texto: string }
  // caso que só a loja decide (desconto, frete, NF, jurídico): envia a resposta
  // útil (se houver texto) E deixa a conversa na tela Atendimento Pendente
  | { tipo: "escalar"; texto: string; motivo: MotivoEscala }
  // não envia e marca tratada — não é mais usado no autônomo (a última fala é
  // sempre da loja); fica para compatibilidade
  | { tipo: "silenciar" }
  // não envia nada e vai pra você — modo NÃO-autônomo (você aprova) ou falha da IA
  | { tipo: "humano"; motivo: string };

// Decide o que fazer com a resposta da IA.
export function decidirAcao({
  decisao,
  autonomo,
  temTextoCliente,
  bloqueadaPorContato,
  ultimaMsgLoja,
}: {
  decisao: Decisao | null;
  autonomo: boolean;
  temTextoCliente: boolean;
  bloqueadaPorContato: boolean;
  jaAguardandoHumano?: boolean;
  ultimaMsgLoja: string;
}): Acao {
  const resposta = (decisao?.resposta || "").trim();
  const ultima = ultimaMsgLoja.trim();
  const repetida = (txt: string) => !!txt && ultima === txt;

  if (bloqueadaPorContato) {
    if (!autonomo) return { tipo: "humano", motivo: "contato_externo" };
    return { tipo: "responder", texto: repetida(MSG_SO_CHAT) ? encerramento(ultima) : MSG_SO_CHAT };
  }

  if (!temTextoCliente) {
    if (!autonomo) return { tipo: "humano", motivo: "anexo" };
    // Só anexo/imagem: pergunta do que se trata; na 2ª vez orienta o caminho
    // do app; depois disso não repete.
    if (ultima !== MSG_PEDIR_DETALHES && ultima !== MSG_ANEXO_ORIENTA)
      return { tipo: "responder", texto: MSG_PEDIR_DETALHES };
    if (ultima === MSG_PEDIR_DETALHES) return { tipo: "responder", texto: MSG_ANEXO_ORIENTA };
    return { tipo: "responder", texto: encerramento(ultima) };
  }

  if (!decisao) return { tipo: "humano", motivo: "ia_sem_resposta" };
  // Agradecimento/ok: encerra com uma frase curta (a da IA ou uma pronta).
  if (decisao.sem_pergunta === true && !decisao.precisa_humano) {
    const ok = resposta && !repetida(resposta) && !contemPromessaRetorno(resposta) && resposta.length <= 160;
    return { tipo: "responder", texto: ok ? resposta : encerramento(ultima) };
  }
  if (!resposta) return { tipo: "humano", motivo: "ia_sem_resposta" };
  // Quem chama já pediu reescrita; se a promessa ficou, não envia.
  if (contemPromessaRetorno(resposta)) return { tipo: "humano", motivo: "promessa" };

  // Escala SÓ nos motivos da lista; precisa_humano sem motivo válido = responder.
  // Se a resposta é só a pergunta pedindo um dado do cliente, a conversa segue.
  const soPedeDado = terminaEmPergunta(resposta);
  const motivo = MOTIVOS_ESCALA.find((m) => m === decisao.motivo_escala);
  const escala = decisao.precisa_humano === true && !!motivo && !soPedeDado;

  if (!autonomo) {
    if (escala) return { tipo: "humano", motivo: motivo! };
    if (decisao.confianca === "baixa") return { tipo: "humano", motivo: "confianca_baixa" };
    return repetida(resposta) ? { tipo: "humano", motivo: "repetida" } : { tipo: "responder", texto: resposta };
  }

  if (escala) return { tipo: "escalar", texto: repetida(resposta) ? encerramento(ultima) : resposta, motivo: motivo! };

  // Anti-papagaio: nunca manda de novo o texto que a loja acabou de enviar.
  return {
    tipo: "responder",
    texto: repetida(resposta) ? encerramento(ultima) : resposta,
  };
}

export const PREFIXO_AGUARDANDO = "aguardando_humano";

export function estaAguardandoHumano(c: {
  escalada?: boolean | null;
  motivo_escala?: string | null;
}) {
  return !!c.escalada && (c.motivo_escala || "").startsWith(PREFIXO_AGUARDANDO);
}

// Re-aviso no Telegram quando o cliente volta a escrever num caso escalado: no
// máximo 1 a cada 30 min por conversa (cliente mandando "?", "??" em sequência).
export function podeReavisar(escaladaEm: string | null | undefined) {
  if (!escaladaEm) return true;
  return Date.now() - new Date(escaladaEm).getTime() > 30 * 60 * 1000;
}

// Registro de cada envio feito por tarefa da fila (CLAUDE.md: gravação em
// plataforma é auditada). Best-effort: falha de log não derruba o envio.
export type RegistroGravacao = {
  tarefa: string;
  marketplace: string;
  loja_id: string;
  alvo: string;
  acao: string;
  texto?: string | null;
  motivo?: string | null;
  ok: boolean;
  resposta?: unknown;
};
