import { NextRequest, NextResponse } from "next/server";
import { responderChatsLote } from "@/lib/shopee/responderChats";
import { responderChatsTikTokLote } from "@/lib/tiktok/responderChats";
import { autorizarAdmin } from "@/lib/autorizacao";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Passivo de "Atendimento Pendente" (T-009): dá a resposta final, com a política
// nova, às conversas que a regra antiga deixou "aguardando humano" dentro da
// janela de mensagem. Só cron/admin. Sem enviar=1 é simulação (não envia nem
// grava). Com tarefa=T-NNN cada envio vai para plataforma_gravacoes.
//   GET /api/chat/passivo?marketplace=shopee|tiktok_shop&loja=<uuid>&limite=10&enviar=1&tarefa=T-009
export async function GET(request: NextRequest) {
  const autz = await autorizarAdmin(request);
  if (!autz.ok) return autz.resposta;

  const q = request.nextUrl.searchParams;
  const marketplace = q.get("marketplace") || "shopee";
  const lojaId = q.get("loja") || "";
  const limite = Math.min(Math.max(Number(q.get("limite") || 10), 1), 25);
  const enviar = q.get("enviar") === "1";
  const tarefa = q.get("tarefa") || undefined;
  if (!/^[0-9a-f-]{36}$/.test(lojaId)) {
    return NextResponse.json({ sucesso: false, erro: "loja inválida" }, { status: 400 });
  }
  if (enviar && !/^T-\d{3}$/.test(tarefa || "")) {
    return NextResponse.json({ sucesso: false, erro: "envio exige tarefa=T-NNN (auditoria)" }, { status: 400 });
  }

  try {
    const args = { lojaId, limite, enviar, autonomo: true, reprocessar: true, tarefa };
    const r =
      marketplace === "tiktok_shop"
        ? await responderChatsTikTokLote(args)
        : await responderChatsLote(args);
    return NextResponse.json({ sucesso: true, marketplace, enviar, ...r });
  } catch (e) {
    return NextResponse.json(
      { sucesso: false, erro: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    );
  }
}
