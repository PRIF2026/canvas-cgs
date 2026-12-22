import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cgsKeys, getErrorMessage, useLojas, useProdutos } from "@/lib/cgs-db";
import { calcularEstoque, produtoCorresponde, type OperacaoEstoque } from "@/lib/estoque";
import { SectionCard } from "./ui-bits";
import { Button } from "@/components/ui/button";

const datasKey = ["cgs", "datas-estoque"] as const;
const prefixo = "estoque_atualizacao:";
const campo = "mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground";

function hoje() {
  const data = new Date();
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

export function EstoqueCard() {
  const queryClient = useQueryClient();
  const produtos = useProdutos();
  const lojas = useLojas();
  const datas = useQuery({
    queryKey: datasKey,
    queryFn: async () => {
      const { data, error } = await supabase.from("configuracoes").select("chave, valor").like("chave", `${prefixo}%`);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((item) => [item.chave.slice(prefixo.length), item.valor]));
    },
  });
  const [busca, setBusca] = useState("");
  const [id, setId] = useState<string | null>(null);
  const [quantidade, setQuantidade] = useState("");
  const [operacao, setOperacao] = useState<OperacaoEstoque>("adicionar");
  const [data, setData] = useState(hoje);
  const [filial, setFilial] = useState("");
  const selecionado = produtos.data?.find((produto) => produto.id === id);
  const resultados = (produtos.data ?? []).filter((produto) => produtoCorresponde(produto, busca));
  let novoEstoque: number | null = null;
  let erroQuantidade = "";
  if (selecionado && quantidade !== "") {
    try { novoEstoque = calcularEstoque(selecionado.estoque, Number(quantidade), operacao); }
    catch (erro) { erroQuantidade = getErrorMessage(erro); }
  }

  const salvar = useMutation({
    mutationFn: async () => {
      if (!selecionado) throw new Error("Selecione um produto.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !lojas.data?.some((loja) => loja.id === filial)) throw new Error("Informe a data de atualização e a filial.");
      const estoque = calcularEstoque(selecionado.estoque, Number(quantidade), operacao);
      const { data: alterados, error } = await supabase.from("produtos")
        .update({ estoque, loja_id: filial }).eq("id", selecionado.id).eq("estoque", selecionado.estoque).select("id");
      if (error) throw error;
      if (!alterados?.length) throw new Error("O estoque mudou ou você não tem permissão para alterá-lo. Atualize a busca e tente novamente.");
      const { error: erroData } = await supabase.from("configuracoes").upsert({ chave: `${prefixo}${selecionado.id}`, valor: data }, { onConflict: "chave" });
      return { erroData: Boolean(erroData) };
    },
    onSuccess: async ({ erroData }) => {
      setQuantidade("");
      await Promise.all([queryClient.invalidateQueries({ queryKey: cgsKeys.produtos }), queryClient.invalidateQueries({ queryKey: datasKey })]);
      if (erroData) toast.warning("Quantidade e filial salvas, mas a data não foi salva. Não repita o ajuste de quantidade.");
      else toast.success("Estoque atualizado.");
    },
    onError: async (erro) => {
      toast.error(getErrorMessage(erro));
      await queryClient.invalidateQueries({ queryKey: cgsKeys.produtos });
    },
  });

  return (
    <SectionCard titulo="Estoque">
      <p className="mb-3 text-sm text-muted-foreground">Localize um produto e adicione ou diminua a quantidade em estoque.</p>
      <label className="block text-xs text-muted-foreground">
        Buscar produto no estoque
        <input className={campo} placeholder="Nome, código de barras, marca ou categoria" value={busca} disabled={salvar.isPending}
          onChange={(evento) => { setBusca(evento.target.value); setId(null); setQuantidade(""); }} />
      </label>
      {(produtos.isPending || lojas.isPending) && <p className="mt-3 text-sm text-muted-foreground">Carregando estoque...</p>}
      {(produtos.isError || lojas.isError) && <div className="mt-3 text-sm text-destructive">Não foi possível carregar o estoque. <Button variant="outline" onClick={() => { void produtos.refetch(); void lojas.refetch(); }}>Tentar novamente</Button></div>}
      {busca.trim() && !selecionado && !produtos.isPending && !produtos.isError && (
        <div className="mt-3 max-h-72 overflow-y-auto rounded-lg border border-border">
          {resultados.length === 0 ? <p className="p-3 text-sm text-muted-foreground">Nenhum produto encontrado no estoque.</p>
            : resultados.map((produto) => (
              <button key={produto.id} type="button" className="flex w-full flex-col gap-1 border-b border-border/60 px-3 py-3 text-left text-sm last:border-0 hover:bg-muted/60" onClick={() => {
                setId(produto.id); setQuantidade(""); setOperacao("adicionar"); setData(hoje()); setFilial(produto.loja_id ?? "");
              }}>
                <span className="font-medium">{produto.nome}</span>
                <span className="text-xs text-muted-foreground">{produto.codigo_barras ?? "Sem código"} · {produto.marca ?? "Sem marca"} · {produto.categoria ?? "Sem categoria"} · {produto.lojas?.nome ?? "Sem filial"} · Estoque: {produto.estoque}</span>
              </button>
            ))}
        </div>
      )}
      {selecionado && (
        <form className="mt-4 rounded-lg border border-border p-3" onSubmit={(evento) => { evento.preventDefault(); if (!salvar.isPending) salvar.mutate(); }}>
          <p className="font-semibold">{selecionado.nome}</p>
          <p className="mt-1 text-sm text-muted-foreground">Estoque atual: <strong className="text-foreground">{selecionado.estoque}</strong> · Filial atual: {selecionado.lojas?.nome ?? "Não informada"}</p>
          <p className="mt-1 text-xs text-muted-foreground">Última atualização de estoque: {datas.data?.[selecionado.id]?.split("-").reverse().join("/") ?? "Não informada"}</p>
          {datas.isError && <p className="mt-1 text-xs text-destructive">Não foi possível consultar a última data de atualização.</p>}
          <fieldset disabled={salvar.isPending} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs text-muted-foreground">Operação de estoque
              <select className={campo} value={operacao} onChange={(evento) => setOperacao(evento.target.value as OperacaoEstoque)}><option value="adicionar">Adicionar quantidade</option><option value="diminuir">Diminuir quantidade</option></select>
            </label>
            <label className="block text-xs text-muted-foreground">Quantidade do ajuste
              <input className={campo} type="number" min={1} step={1} required value={quantidade} onChange={(evento) => setQuantidade(evento.target.value)} />
            </label>
            <label className="block text-xs text-muted-foreground">Data de atualização
              <input className={campo} type="date" required value={data} onChange={(evento) => setData(evento.target.value)} />
            </label>
            <label className="block text-xs text-muted-foreground">Filial do estoque
              <select className={campo} required value={filial} onChange={(evento) => setFilial(evento.target.value)}><option value="">Selecione a filial</option>{(lojas.data ?? []).map((loja) => <option key={loja.id} value={loja.id}>{loja.nome}</option>)}</select>
            </label>
          </fieldset>
          <p className="mt-3 text-sm" aria-live="polite">{erroQuantidade ? <span className="text-destructive">{erroQuantidade}</span> : novoEstoque !== null ? <>Estoque após o ajuste: <strong>{novoEstoque}</strong></> : "Informe a quantidade para conferir o novo estoque."}</p>
          <p className="mt-1 text-xs text-muted-foreground">A filial escolhida será a filial deste produto. Este ajuste não altera vendas anteriores.</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={salvar.isPending} onClick={() => { setId(null); setQuantidade(""); }}>Escolher outro produto</Button>
            <Button type="submit" disabled={salvar.isPending || novoEstoque === null || !data || !filial}>{salvar.isPending ? "Salvando estoque..." : "Salvar estoque"}</Button>
          </div>
        </form>
      )}
    </SectionCard>
  );
}