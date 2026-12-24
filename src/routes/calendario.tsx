import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader, SectionCard } from "@/components/cgs/ui-bits";
import { brl, SORTEIOS, VALORES_DIA_PADRAO } from "@/lib/cgs-data";
import { EXEMPLO_JANEIRO_2027 } from "@/lib/calendario-exemplo";

export const Route = createFileRoute("/calendario")({
  validateSearch: (search: Record<string, unknown>): { periodo?: string } => ({
    ...(typeof search["periodo"] === "string" ? { periodo: search["periodo"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Calendário · PROJETO 7 CORES – CGS" },
      { name: "description", content: "Calendário de prêmios por dia do mês, com valores configuráveis, cartelas premiadas e valor distribuído." },
      { property: "og:title", content: "Calendário · PROJETO 7 CORES – CGS" },
      { property: "og:description", content: "Valores de prêmio por dia do mês, configuráveis pelo administrador." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Calendario,
});

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function Calendario() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const periodo = search.periodo && /^(2026-(0[1-9]|1[0-2])|2027-01)$/.test(search.periodo) ? search.periodo : "2027-01";
  const ano = Number(periodo.slice(0, 4));
  const mes = Number(periodo.slice(5)) - 1;
  const exemplo = periodo === "2027-01";
  const [edicoes, setEdicoes] = useState<Record<string, Record<number, number>>>({});
  const valores = edicoes[periodo] ?? (exemplo ? EXEMPLO_JANEIRO_2027 : VALORES_DIA_PADRAO);
  const [edit, setEdit] = useState<number | null>(null);

  const total = new Date(ano, mes + 1, 0).getDate();
  const dias = Array.from({ length: total }, (_, i) => i + 1);
  const referencia = `${String(mes + 1).padStart(2, "0")}/${ano}`;
  const premiadosPorDia = (d: number) => SORTEIOS.filter((s) => s.numero === d && s.mesReferencia === referencia).reduce((a, s) => a + s.ganhadores, 0);
  const distribuido = dias.reduce((a, d) => a + (premiadosPorDia(d) > 0 ? (valores[d] ?? 0) : 0), 0);

  return (
    <>
      <PageHeader
        titulo="Calendário de prêmios"
        descricao="Cada dia do mês possui um valor em dinheiro configurável pelo painel administrativo."
        acoes={
          <select aria-label="Mês do calendário" value={periodo} onChange={(e) => { setEdit(null); void navigate({ search: { periodo: e.target.value } }); }} className="rounded-lg border border-input bg-background px-3 py-2 text-sm">
            <option value="2027-01">Janeiro/2027 · Exemplo</option>
            {MESES.map((m, i) => <option key={m} value={`2026-${String(i + 1).padStart(2, "0")}`}>{m}/2026</option>)}
          </select>
        }
      />

      {exemplo ? (
        <SectionCard titulo="Exemplo · Janeiro de 2027">
          <p className="text-sm text-foreground">Valor apurado de <strong>{brl(30000)}</strong> dividido pelos 31 dias de janeiro.</p>
          <p className="mt-2 text-sm text-muted-foreground">31 valores diferentes em ordem aleatória: alguns acima de R$ 2.000,00, outros abaixo de R$ 1.000,00 e outros abaixo de R$ 500,00. Nenhum valor se repete, e a soma é R$ 30.000,00.</p>
          <p className="mt-2 text-xs text-muted-foreground">Simulação: não registra sorteios nem pagamentos. Alterações nos valores são apenas para visualização e não são salvas.</p>
        </SectionCard>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <SectionCard titulo="Total programado"><p className="font-display text-2xl font-bold">{brl(dias.reduce((a, d) => a + (valores[d] ?? 0), 0))}</p></SectionCard>
        <SectionCard titulo="Valor distribuído"><p className="font-display text-2xl font-bold text-selo-4">{brl(distribuido)}</p></SectionCard>
        <SectionCard titulo="Dias com sorteio"><p className="font-display text-2xl font-bold text-selo-6">{dias.filter((d) => premiadosPorDia(d) > 0).length}</p></SectionCard>
      </div>

      <SectionCard titulo={`${MESES[mes]} de ${ano} · ${total} dias`}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {dias.map((d) => {
            const premiados = premiadosPorDia(d);
            const cor = `var(--selo-${((d - 1) % 7) + 1})`;
            return (
              <div key={d} className="overflow-hidden rounded-lg border border-border bg-card">
                <div className="h-1.5 w-full" style={{ background: cor }} />
                <div className="space-y-1 p-2.5">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1">
                    <span className="font-display text-lg font-bold text-foreground">{d}</span>
                    {premiados > 0 ? (
                      <span className="shrink-0 rounded-full bg-selo-4/15 px-1.5 py-0.5 text-[10px] font-semibold text-selo-4">sorteado</span>
                    ) : null}
                  </div>
                  {edit === d ? (
                    <input
                      autoFocus
                      type="number"
                      defaultValue={valores[d]}
                      onBlur={(e) => { setEdicoes((prev) => ({ ...prev, [periodo]: { ...valores, [d]: Number(e.target.value) || 0 } })); setEdit(null); }}
                      className="w-full rounded border border-input bg-background px-1.5 py-1 text-xs"
                    />
                  ) : (
                    <button onClick={() => setEdit(d)} className="block w-full truncate text-left text-sm font-semibold text-foreground hover:underline">
                      {brl(valores[d] ?? 0)}
                    </button>
                  )}
                  <p className="text-[11px] text-muted-foreground">
                    {premiados > 0 ? `${premiados} cartela(s) · ${brl((valores[d] ?? 0) / premiados)} cada` : "disponível"}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Clique em um valor para editá-lo. Meses de 28 ou 30 dias não exibem os dias 29, 30 e 31.
        </p>
      </SectionCard>
    </>
  );
}
