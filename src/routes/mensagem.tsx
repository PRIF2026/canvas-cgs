import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MessageSquare, Send } from "lucide-react";
import { PageHeader, SectionCard } from "@/components/cgs/ui-bits";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { useClientes, getErrorMessage } from "@/lib/cgs-db";
import { historicoMensagens, prefixoDestinatario, registroMensagem, type DestinoMensagem, type Mensagem } from "@/lib/mensagens";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/mensagem")({
  validateSearch: (search: Record<string, unknown>): { historico?: string; pessoa?: string; pagina?: number } => ({
    ...(typeof search["historico"] === "string" ? { historico: search["historico"] } : {}),
    ...(typeof search["pessoa"] === "string" ? { pessoa: search["pessoa"] } : {}),
    ...(typeof search["pagina"] === "number" && Number.isFinite(search["pagina"]) ? { pagina: search["pagina"] } : {}),
  }),
  head: () => ({ meta: [
    { title: "Mensagem · CGS" },
    { name: "description", content: "Mensagens para um cliente ou todos os clientes no Cartela Digital." },
    { property: "og:title", content: "Mensagem · CGS" },
    { property: "og:description", content: "Comunique-se com seus clientes pelo Cartela Digital." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: TelaMensagem,
});

type Envio = { destino: DestinoMensagem; mensagem: Mensagem; destinatario: string };

function TelaMensagem() {
  const queryClient = useQueryClient();
  const clientesQuery = useClientes();
  const clientes = clientesQuery.data ?? [];
  const [tipo, setTipo] = useState<"pessoa" | "todos">("pessoa");
  const [clienteId, setClienteId] = useState("");
  const [busca, setBusca] = useState("");
  const [titulo, setTitulo] = useState("");
  const [texto, setTexto] = useState("");
  const [confirmacao, setConfirmacao] = useState<Envio | null>(null);
  const [ultimoEnvio, setUltimoEnvio] = useState("");
  const selecionado = clientes.find((c) => c.id === clienteId);
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const lista = clientes.filter((c) => `${c.nome} ${c.associado ?? ""} ${c.carteira ?? ""}`.toLocaleLowerCase("pt-BR").includes(termo));
  const destinatario = tipo === "todos" ? "Todos os clientes cadastrados" : selecionado?.nome ?? "Nenhum cliente selecionado";
  const podeEnviar = !clientesQuery.isLoading && !clientesQuery.error && clientes.length > 0 && titulo.trim() !== "" && texto.trim() !== "" && (tipo === "todos" || !!selecionado);
  const enviar = useMutation({
    mutationFn: async (envio: Envio) => {
      const { data, error } = await supabase.from("configuracoes")
        .upsert(registroMensagem(envio.destino, envio.mensagem), { onConflict: "chave" }).select("chave").single();
      if (error) throw error;
      if (!data) throw new Error("Não foi possível salvar a mensagem.");
    },
    onSuccess: (_, envio) => {
      void queryClient.invalidateQueries({ queryKey: ["cgs", "historico-mensagens"] });
      setUltimoEnvio(`Mensagem disponibilizada para: ${envio.destinatario}.`);
      setConfirmacao(null); setTitulo(""); setTexto("");
      toast.success("Mensagem disponibilizada no Cartela Digital.");
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  function prepararEnvio() {
    if (!podeEnviar || enviar.isPending) return;
    setConfirmacao({
      destino: tipo === "todos" ? { tipo: "todos" } : { tipo: "pessoa", clienteId },
      mensagem: { id: crypto.randomUUID(), titulo: titulo.trim(), texto: texto.trim(), data: new Date().toISOString() },
      destinatario,
    });
  }

  return <>
    <PageHeader titulo="Mensagem" descricao="Selecione um cliente ou todos os clientes para receber uma mensagem no Cartela Digital." />
    {ultimoEnvio && <p role="status" className="rounded-lg border border-border bg-muted p-4 text-sm">{ultimoEnvio}</p>}
    <div className="grid gap-6 lg:grid-cols-2">
      <SectionCard titulo="Quem vai receber">
        <fieldset disabled={enviar.isPending}>
          <legend className="mb-3 text-sm font-medium">Destinatários</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm"><input type="radio" name="destinatarios" checked={tipo === "pessoa"} onChange={() => setTipo("pessoa")} />Por pessoa</label>
            <label className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm"><input type="radio" name="destinatarios" checked={tipo === "todos"} onChange={() => setTipo("todos")} />Todos os clientes</label>
          </div>
          {clientesQuery.isLoading ? <p role="status" className="mt-4 text-sm text-muted-foreground">Carregando clientes...</p>
            : clientesQuery.error ? <div role="alert" className="mt-4 text-sm"><p>Não foi possível carregar os clientes.</p><Button variant="outline" className="mt-2" onClick={() => void clientesQuery.refetch()}>Tentar novamente</Button></div>
            : clientes.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Nenhum cliente cadastrado.</p>
            : tipo === "todos" ? <p className="mt-4 text-sm text-muted-foreground">A mensagem ficará disponível para todos os clientes no Cartela Digital.</p>
            : <div className="mt-4 space-y-3">
              <label className="block text-sm font-medium">Buscar cliente
                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, número de associado ou carteira" className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" />
              </label>
              <div className="max-h-80 space-y-2 overflow-y-auto" role="group" aria-label="Clientes disponíveis">
                {lista.map((c) => <label key={c.id} className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${clienteId === c.id ? "border-primary bg-muted" : "border-border"}`}>
                  <input type="radio" name="cliente" aria-label={c.nome} checked={clienteId === c.id} onChange={() => setClienteId(c.id)} className="mt-1 shrink-0" />
                  <span className="min-w-0"><span className="block break-words font-semibold">{c.nome}</span><span className="text-xs text-muted-foreground">Associado: {c.associado ?? "—"} · Carteira: {c.carteira ?? "—"}</span></span>
                </label>)}
                {lista.length === 0 && <p className="text-sm text-muted-foreground">Nenhum cliente encontrado.</p>}
              </div>
            </div>}
        </fieldset>
      </SectionCard>
      <SectionCard titulo="Escrever mensagem">
        <form onSubmit={(e) => { e.preventDefault(); prepararEnvio(); }} className="space-y-4">
          <label className="block text-sm font-medium">Título da mensagem<input required maxLength={200} value={titulo} disabled={enviar.isPending} onChange={(e) => setTitulo(e.target.value)} className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" /></label>
          <label className="block text-sm font-medium">Texto da mensagem<textarea required maxLength={10000} rows={7} value={texto} disabled={enviar.isPending} onChange={(e) => setTexto(e.target.value)} className="mt-1 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm" /></label>
          <div className="rounded-lg border border-border bg-muted p-3 text-sm"><p className="font-semibold">Destinatário: {destinatario}</p><p className="mt-1 text-muted-foreground">A mensagem aparece quando o cliente abre ou atualiza a cartela. Não é enviada por WhatsApp ou e-mail.</p></div>
          <Button type="submit" disabled={!podeEnviar || enviar.isPending}><Send className="h-4 w-4" />{enviar.isPending ? "Enviando..." : "Enviar mensagem"}</Button>
        </form>
      </SectionCard>
    </div>
    <SectionCard titulo="Prévia da mensagem">
      <div className="flex items-start gap-3"><MessageSquare className="mt-1 h-5 w-5 shrink-0 text-primary" /><div className="min-w-0"><h3 className="break-words font-semibold">{titulo.trim() || "Título da mensagem"}</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{texto.trim() || "O texto que você escrever aparecerá aqui."}</p></div></div>
    </SectionCard>
    <HistoricoMensagens clientes={clientes} carregandoClientes={clientesQuery.isLoading} erroClientes={!!clientesQuery.error} />
    <AlertDialog open={!!confirmacao} onOpenChange={(open) => { if (!open && !enviar.isPending) setConfirmacao(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Confirmar envio da mensagem?</AlertDialogTitle><AlertDialogDescription>Destinatário: {confirmacao?.destinatario}. A mensagem ficará disponível no Cartela Digital.</AlertDialogDescription></AlertDialogHeader>
        <p className="break-words text-sm font-semibold">{confirmacao?.mensagem.titulo}</p>
        <AlertDialogFooter><AlertDialogCancel disabled={enviar.isPending}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={enviar.isPending} onClick={(e) => { e.preventDefault(); if (confirmacao) enviar.mutate(confirmacao); }}>{enviar.isPending ? "Enviando..." : "Confirmar envio"}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}

function HistoricoMensagens({ clientes, carregandoClientes, erroClientes }: { clientes: { id: string; nome: string; associado: string | null; carteira: string | null }[]; carregandoClientes: boolean; erroClientes: boolean }) {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tipo = search.historico === "pessoa" ? "pessoa" : "todos";
  const pessoa = clientes.find((cliente) => cliente.id === search.pessoa);
  const pagina = Math.max(1, Math.floor(search.pagina ?? 1));
  const destino: DestinoMensagem | null = tipo === "todos" ? { tipo: "todos" } : pessoa ? { tipo: "pessoa", clienteId: pessoa.id } : null;
  const historico = useQuery({
    queryKey: ["cgs", "historico-mensagens", tipo, tipo === "pessoa" ? pessoa?.id : "", pagina],
    enabled: !!destino,
    queryFn: async () => {
      if (!destino) return { mensagens: [], proxima: false };
      const { data, error } = await supabase.from("configuracoes").select("chave, valor")
        .like("chave", `${prefixoDestinatario(destino)}%`).order("chave", { ascending: false })
        .range((pagina - 1) * 20, pagina * 20);
      if (error) throw error;
      return { mensagens: historicoMensagens((data ?? []).slice(0, 20), destino), proxima: (data?.length ?? 0) > 20 };
    },
  });
  const campo = "mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";
  return <SectionCard titulo="Histórico de mensagens enviadas" acao={<Button variant="outline" size="sm" disabled={!destino || historico.isFetching} onClick={() => void historico.refetch()}>Atualizar histórico</Button>}>
    <div role="group" aria-label="Filtros do histórico" className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-medium">Consultar mensagens
        <select className={campo} value={tipo} onChange={(e) => void navigate({ search: { historico: e.target.value }, replace: true })}>
          <option value="todos">Todos</option><option value="pessoa">Por pessoa</option>
        </select>
      </label>
      {tipo === "pessoa" && <label className="block text-sm font-medium">Pessoa do histórico
        <select className={campo} disabled={carregandoClientes || erroClientes} value={pessoa?.id ?? ""} onChange={(e) => void navigate({ search: { historico: tipo, ...(e.target.value ? { pessoa: e.target.value } : {}) }, replace: true })}>
          <option value="">Selecione um cliente</option>
          {clientes.map((cliente) => <option key={cliente.id} value={cliente.id}>{cliente.nome} · Associado: {cliente.associado ?? "—"} · Carteira: {cliente.carteira ?? "—"}</option>)}
        </select>
      </label>}
    </div>
    <p className="mt-3 text-sm text-muted-foreground">{tipo === "todos" ? "Somente mensagens enviadas para todos os clientes." : "Somente mensagens enviadas individualmente para a pessoa selecionada."}</p>
    <div className="mt-4 space-y-3" aria-live="polite">
      {tipo === "pessoa" && erroClientes ? <p role="alert" className="text-sm">Não foi possível carregar os clientes para consultar o histórico.</p>
        : !destino ? <p className="text-sm text-muted-foreground">{carregandoClientes ? "Carregando clientes..." : "Selecione uma pessoa para consultar as mensagens enviadas."}</p>
        : historico.isPending ? <p role="status" className="text-sm">Carregando histórico...</p>
        : historico.error ? <div role="alert" className="text-sm"><p>Não foi possível carregar o histórico.</p><Button className="mt-2" variant="outline" onClick={() => void historico.refetch()}>Tentar novamente</Button></div>
        : <>
          {historico.data?.mensagens.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma mensagem enviada {tipo === "todos" ? "para todos os clientes" : "para esta pessoa"} nesta página.</p>}
          {historico.data?.mensagens.map((mensagem) => <article key={mensagem.id} className="min-w-0 rounded-lg border border-border p-4">
            <p className="text-xs text-muted-foreground">Destinatário: {tipo === "todos" ? "Todos os clientes cadastrados" : pessoa?.nome} · <time dateTime={mensagem.data}>{new Date(mensagem.data).toLocaleString("pt-BR")}</time></p>
            <h3 className="mt-2 break-words font-semibold">{mensagem.titulo}</h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm">{mensagem.texto}</p>
          </article>)}
          <div className="flex items-center justify-between gap-3">
            <Button variant="outline" disabled={pagina === 1} onClick={() => void navigate({ search: (prev) => ({ ...prev, pagina: pagina - 1 }), replace: true })}>Anterior</Button>
            <span className="text-sm text-muted-foreground">Página {pagina}</span>
            <Button variant="outline" disabled={!historico.data?.proxima} onClick={() => void navigate({ search: (prev) => ({ ...prev, pagina: pagina + 1 }), replace: true })}>Próxima</Button>
          </div>
        </>}
    </div>
  </SectionCard>;
}