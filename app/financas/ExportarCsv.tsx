"use client";

// Botão "Exportar CSV": recebe as linhas já prontas do servidor e baixa no navegador (separador ;, decimal com vírgula).
export default function ExportarCsv({ nome, colunas, linhas }: { nome: string; colunas: { k: string; r: string }[]; linhas: Record<string, unknown>[] }) {
  const baixar = () => {
    const cel = (v: unknown) => {
      if (v === null || v === undefined) return "";
      if (typeof v === "number") return String(v).replace(".", ",");
      const s = String(v);
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const txt = [colunas.map((c) => c.r).join(";"), ...linhas.map((l) => colunas.map((c) => cel(l[c.k])).join(";"))].join("\n");
    const url = URL.createObjectURL(new Blob(["﻿" + txt], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = nome;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <button type="button" onClick={baixar} disabled={!linhas.length} className="rounded-lg border border-borda bg-superficie-2 px-3 py-1.5 text-xs font-semibold text-texto hover:bg-superficie disabled:opacity-50">
      Exportar CSV ({linhas.length})
    </button>
  );
}
