// Conferência "tela × banco" do relatório "Pedidos com repasse negativo" (Finanças > Custos Shopee).
// Só roda com acesso ao banco (.env.local); sem ele, é pulado.
import { describe, expect, it } from "vitest";
import { rpc, temBanco, janelaFechada } from "./banco";

type Linha = { order_sn: string; repasse: number; ajustes: number; saldo: number; motivo: string };
type Resumo = { pedidos: number; valor: number; por_motivo: { motivo: string; pedidos: number; valor: number }[]; por_loja: { pedidos: number; valor: number }[] };

describe.skipIf(!temBanco())("Repasse negativo × banco", () => {
  it("resumo bate com a lista e cada linha tem saldo = repasse + ajustes < 0", async () => {
    const { inicio, fim } = janelaFechada(30);
    const lista = await rpc<Linha[]>("pedidos_repasse_negativo", { p_loja_ids: null, p_inicio: inicio, p_fim: fim, p_limite: 100000 });
    const resumo = await rpc<Resumo>("pedidos_repasse_negativo_resumo", { p_loja_ids: null, p_inicio: inicio, p_fim: fim });
    expect(lista.length).toBe(Number(resumo.pedidos));
    const soma = lista.reduce((s, l) => s + Number(l.saldo), 0);
    expect(Math.abs(soma - Number(resumo.valor))).toBeLessThan(0.05);
    expect(resumo.por_motivo.reduce((s, m) => s + Number(m.pedidos), 0)).toBe(Number(resumo.pedidos));
    expect(resumo.por_loja.reduce((s, m) => s + Number(m.pedidos), 0)).toBe(Number(resumo.pedidos));
    for (const l of lista) {
      expect(Number(l.saldo)).toBeLessThan(0);
      expect(Math.abs(Number(l.repasse) + Number(l.ajustes) - Number(l.saldo))).toBeLessThan(0.01);
      expect(l.motivo).toBeTruthy();
    }
  });
});
