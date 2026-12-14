import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/uso", () => ({ registrarUsoIA: async () => {} }));
vi.mock("@/lib/ia", () => ({ MODELO_IA: "x", ESFORCO_IA: "low" }));
import { contemPromessaRetorno, decidirAcao, MSG_ANEXO_ORIENTA, MSG_PEDIR_DETALHES, MSG_SO_CHAT, rotuloMotivoEscala } from "@/lib/chat/comum";

const d = (x: Partial<Parameters<typeof decidirAcao>[0]["decisao"] & object>) => ({
  categoria: "outro",
  confianca: "alta",
  precisa_humano: false,
  motivo_escala: "nenhum",
  sem_pergunta: false,
  resposta: "",
  ...x,
});
const base = { autonomo: true, temTextoCliente: true, bloqueadaPorContato: false, ultimaMsgLoja: "" };

describe("política T-009 (robô resolve, não promete retorno)", () => {
  it("reconhece as promessas antigas", () => {
    expect(contemPromessaRetorno("Seu caso já está com a nossa equipe, tá? Assim que a gente tiver a resposta, te chamamos por aqui mesmo 🙏")).toBe(true);
    expect(contemPromessaRetorno("Vou pedir pra alguém da nossa equipe olhar seu caso com atenção e te respondemos por aqui mesmo, tá? 🙏")).toBe(true);
    expect(contemPromessaRetorno("Já deixei seu caso marcado aqui.")).toBe(true);
    expect(contemPromessaRetorno("Abra a Devolução/Reembolso pelo app em Eu > Minhas Compras.")).toBe(false);
  });

  it("agradecimento recebe encerramento curto (última fala é da loja)", () => {
    const a = decidirAcao({ ...base, decisao: d({ sem_pergunta: true }) });
    expect(a.tipo).toBe("responder");
    if (a.tipo === "responder") expect(a.texto.length).toBeGreaterThan(5);
    const b = decidirAcao({ ...base, decisao: d({ sem_pergunta: true, resposta: "Por nada! 😊" }) });
    expect(b).toEqual({ tipo: "responder", texto: "Por nada! 😊" });
  });

  it("precisa_humano sem motivo da lista vira resposta", () => {
    const a = decidirAcao({ ...base, decisao: d({ precisa_humano: true, resposta: "Abra a devolução pelo app." }) });
    expect(a).toEqual({ tipo: "responder", texto: "Abra a devolução pelo app." });
  });

  it("desconto escala COM resposta enviada", () => {
    const a = decidirAcao({ ...base, decisao: d({ precisa_humano: true, motivo_escala: "desconto", resposta: "O preço do anúncio é o vigente; cupons aparecem na página da loja." }) });
    expect(a.tipo).toBe("escalar");
    if (a.tipo === "escalar") {
      expect(a.motivo).toBe("desconto");
      expect(a.texto).toContain("cupons");
    }
  });

  it("promessa que sobrou da reescrita não é enviada", () => {
    const a = decidirAcao({ ...base, decisao: d({ resposta: "Alguém da equipe vai olhar e te responder." }) });
    expect(a.tipo).toBe("humano");
  });

  it("contato externo vira a mensagem de só-chat", () => {
    expect(decidirAcao({ ...base, bloqueadaPorContato: true, decisao: d({}) })).toEqual({ tipo: "responder", texto: MSG_SO_CHAT });
  });

  it("anexo: pede detalhes, depois orienta, depois encerra", () => {
    const s = { ...base, temTextoCliente: false, decisao: null };
    expect(decidirAcao({ ...s, ultimaMsgLoja: "" })).toEqual({ tipo: "responder", texto: MSG_PEDIR_DETALHES });
    expect(decidirAcao({ ...s, ultimaMsgLoja: MSG_PEDIR_DETALHES })).toEqual({ tipo: "responder", texto: MSG_ANEXO_ORIENTA });
    expect(decidirAcao({ ...s, ultimaMsgLoja: MSG_ANEXO_ORIENTA }).tipo).toBe("responder");
  });

  it("modo aprovação: escala vai pra você sem enviar", () => {
    const a = decidirAcao({ ...base, autonomo: false, decisao: d({ precisa_humano: true, motivo_escala: "juridico", resposta: "Pode abrir a devolução pelo app." }) });
    expect(a).toEqual({ tipo: "humano", motivo: "juridico" });
  });

  it("rótulo do motivo", () => {
    expect(rotuloMotivoEscala("escala: frete_loja")).toBe("Quer que a loja pague o frete");
    expect(rotuloMotivoEscala("aguardando_humano: produto")).toContain("Regra antiga");
  });
});
