import { NextResponse, type NextRequest } from "next/server";
import { atualizarSessao } from "@/lib/supabase/middleware";

// Rotas chamadas pela Vercel (cron). Ficam liberadas via CRON_SECRET.
const ROTAS_CRON = [
  "/api/shopee/pedidos/criar-lotes-automatico",
  "/api/shopee/pedidos/processar-lotes",
  "/api/shopee/pedidos/enriquecer-detalhes",
  "/api/shopee/pedidos/enriquecer-financeiro",
  "/api/shopee/pedidos/resync-status",
  "/api/shopee/pedidos/processar-backfill",
  "/api/shopee/pedidos/enriquecer-backfill",
  "/api/shopee/pedidos/enriquecer-financeiro-backfill",
  "/api/shopee/pedidos/revisar-status",
  "/api/shopee/avaliacoes/responder",
  "/api/shopee/avaliacoes/sincronizar",
  "/api/shopee/chat/sincronizar",
  "/api/shopee/chat/responder",
  "/api/chat/passivo",
  "/api/shopee/produtos/descricoes",
  "/api/shopee/produtos/variacoes",
  "/api/shopee/carteira/sincronizar",
  "/api/shopee/regiao/enriquecer",
  "/api/shopee/ads/sincronizar",
  "/api/shopee/ads/backfill",
  "/api/shopee/ads/probe-gms",
  "/api/shopee/ads/coletar",
  "/api/shopee/ads/reforco",
  "/api/shopee/ads/aplicar-ideal",
  "/api/shopee/ads/relatorio-semanal",
  "/api/shopee/pedidos/resumo-diario",
  "/api/shopee/escrow/debug",
  "/api/shopee/debug/sondar",
  "/api/shopee/escrow/backfill",
  "/api/shopee/ams/sondar",
  "/api/shopee/devolucoes/sondar",
  "/api/devolucoes/sincronizar",
  "/api/estoque/sincronizar",
  "/api/lives/sincronizar",
  "/api/campanhas/sincronizar",
  "/api/upseller/sondar",
  "/api/shopee/ams/token-refresh",
  "/api/shopee/ams/debug",
  "/api/shopee/ams/coletar",
  "/api/shopee/saude/coletar",
  "/api/shopee/produtos/sincronizar-todos",
  "/api/tiktok/pedidos/sincronizar",
  "/api/tiktok/pedidos/resync-status",
  "/api/tiktok/token/refresh",
  "/api/tiktok/sondar",
  "/api/tiktok/financeiro/sincronizar",
  "/api/tiktok/chat/sincronizar",
  "/api/tiktok/chat/responder",
  "/api/creators/coletar",
  "/api/creators/diario",
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1) Webhook do Telegram e coletor da extensão: já se protegem por segredo
  //    próprio no header (não têm sessão de usuário). Deixa passar.
  if (pathname === "/api/telegram/webhook" || pathname === "/api/tiktok/webhook" || pathname === "/api/insights/coletor") {
    return NextResponse.next();
  }

  // 2) Rotas de cron: são acionadas de DUAS formas.
  //    a) Pela Vercel (cron): manda "Authorization: Bearer $CRON_SECRET" -> passa.
  //    b) Por um usuário logado, pelos botões da tela de Sincronização (POST):
  //       não manda o Bearer -> cai na verificação de sessão (atualizarSessao),
  //       que deixa passar se estiver logado (e a rota escopa por conta).
  //    Enquanto CRON_SECRET não estiver configurado, libera por caminho.
  if (ROTAS_CRON.includes(pathname)) {
    const segredo = process.env.CRON_SECRET;
    // Sem CRON_SECRET configurado NÃO libera (fail-closed): antes caía em next() e
    // deixava públicas rotas que alteram Ads e mandam mensagem a clientes.
    if (!segredo) {
      return NextResponse.json(
        { sucesso: false, erro: "CRON_SECRET não configurado no servidor; rotas de cron bloqueadas." },
        { status: 503 }
      );
    }
    const auth = request.headers.get("authorization");
    if (auth === `Bearer ${segredo}`) return NextResponse.next(); // cron Vercel
    return atualizarSessao(request); // usuário logado acionando pela tela
  }

  // 3) Todo o resto exige usuário logado.
  return atualizarSessao(request);
}

export const config = {
  // Roda em tudo, menos assets estáticos do Next e arquivos públicos.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
