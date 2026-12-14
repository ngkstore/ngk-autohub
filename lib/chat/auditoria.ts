import { supabase } from "@/lib/supabase";
import type { RegistroGravacao } from "@/lib/chat/comum";

// Grava em plataforma_gravacoes cada ação feita por tarefa da fila (T-NNN):
// tarefa, alvo, o que foi enviado e a resposta da plataforma. Best-effort.
export async function registrarGravacao(r: RegistroGravacao) {
  try {
    await supabase.from("plataforma_gravacoes").insert({
      tarefa: r.tarefa,
      marketplace: r.marketplace,
      loja_id: r.loja_id,
      alvo: r.alvo,
      acao: r.acao,
      texto: r.texto ?? null,
      motivo: r.motivo ?? null,
      ok: r.ok,
      resposta: r.resposta === undefined ? null : r.resposta,
    });
  } catch {
    // log não derruba o envio
  }
}
