import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { acessoCartelaSchema, clienteConfere, montarCartela, PREFIXO_FOTO } from "@/lib/cartela-publica";
import { chaveExclusaoMensagem, mensagensDoCliente, prefixoDestinatario, registroExclusaoMensagem } from "@/lib/mensagens";

const pedidoSchema = acessoCartelaSchema.extend({
  acao: z.enum(["consultar", "excluir_mensagem"]).optional(),
  mensagem_id: z.string().uuid().optional(),
}).refine((pedido) => pedido.acao !== "excluir_mensagem" || !!pedido.mensagem_id, {
  message: "Informe a mensagem a excluir.", path: ["mensagem_id"],
});

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
};

const responder = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store" } });

/**
 * Leitura do CGS para o aplicativo Cartela Digital.
 * Usa a chave de serviço, se existir, ou a conta de integração do CGS (e-mail e senha guardados como segredos).
 */
async function clienteServidor() {
  const url = process.env["SUPABASE_URL"];
  const servico = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  const publica = process.env["SUPABASE_PUBLISHABLE_KEY"];
  const email = process.env["CGS_INTEGRACAO_EMAIL"];
  const senha = process.env["CGS_INTEGRACAO_SENHA"];
  if (!url) return null;
  const opcoes = { auth: { persistSession: false, autoRefreshToken: false, storage: undefined } };

  if (servico) return createClient<Database>(url, servico, opcoes);
  if (!publica || !email || !senha) return null;

  const supabase = createClient<Database>(url, publica, opcoes);
  const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (error) {
    console.error("CGS integração: falha ao entrar com a conta de integração", error.message);
    return null;
  }
  return supabase;
}

export const Route = createFileRoute("/api/public/cartela")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        let corpo: unknown;
        try {
          corpo = await request.json();
        } catch {
          return responder({ error: "Envie telefone e CPF." }, 400);
        }
        const acesso = pedidoSchema.safeParse(corpo);
        if (!acesso.success) {
          return responder({ error: acesso.error.issues[0]?.message ?? "Telefone ou CPF inválido." }, 400);
        }

        const supabase = await clienteServidor();
        if (!supabase) return responder({ error: "Consulta do CGS indisponível no momento." }, 503);

        // Telefone e CPF podem estar salvos com ou sem pontuação: compara apenas os números.
        const candidatos: { id: string; telefone: string | null; cpf: string | null }[] = [];
        for (let inicio = 0; ; inicio += 1000) {
          const { data, error } = await supabase
            .from("clientes")
            .select("id, telefone, cpf")
            .not("cpf", "is", null)
            .range(inicio, inicio + 999);
          if (error) {
            console.error("CGS integração: erro ao buscar clientes", error.message);
            return responder({ error: "Não foi possível consultar o CGS." }, 500);
          }
          candidatos.push(...(data ?? []));
          if (!data || data.length < 1000) break;
        }

        const encontrado = candidatos.find((c) => clienteConfere(c, acesso.data));
        if (!encontrado) return responder({ error: "Associado não encontrado." }, 404);

        if (acesso.data.acao === "excluir_mensagem" && acesso.data.mensagem_id) {
          const mensagemId = acesso.data.mensagem_id;
          // O cliente vem do telefone + CPF verificados, nunca de um ID enviado pelo chamador.
          const destinos = [{ tipo: "todos" } as const, { tipo: "pessoa", clienteId: encontrado.id } as const];
          const registros = await Promise.all(destinos.map((destino) => supabase.from("configuracoes")
            .select("chave, valor").like("chave", `${prefixoDestinatario(destino)}%:${mensagemId}`).limit(1)));
          if (registros.some((registro) => registro.error)) return responder({ error: "Não foi possível consultar a mensagem." }, 500);
          if (!mensagensDoCliente(registros.flatMap((registro) => registro.data ?? []), encontrado.id).some((mensagem) => mensagem.id === mensagemId)) {
            return responder({ error: "Mensagem não encontrada." }, 404);
          }
          const { error } = await supabase.from("configuracoes").upsert(
            registroExclusaoMensagem(encontrado.id, mensagemId, new Date().toISOString()),
            { onConflict: "chave", ignoreDuplicates: true },
          );
          if (error) return responder({ error: "Não foi possível registrar a exclusão. Tente novamente." }, 500);
          return responder({ ok: true, mensagem_id: mensagemId });
        }

        const [cliente, selos, foto, vendas, sorteios] = await Promise.all([
          supabase
            .from("clientes")
            .select("nome, associado, carteira, pontos, programada, data_sorteada, numero_sorteado")
            .eq("id", encontrado.id)
            .single(),
          supabase.from("selos_cliente").select("selo, data").eq("cliente_id", encontrado.id).order("data"),
          supabase.from("configuracoes").select("valor").eq("chave", `${PREFIXO_FOTO}${encontrado.id}`).maybeSingle(),
          supabase
            .from("vendas")
            .select("data, quantidade, valor_unitario, pontos, selo, produtos(nome), lojas(nome)")
            .eq("cliente_id", encontrado.id)
            .order("data", { ascending: false }),
          supabase
            .from("sorteios")
            .select("numero, mes_referencia, data_sorteio, status_premio")
            .eq("cliente_id", encontrado.id),
        ]);
        if (cliente.error || !cliente.data) return responder({ error: "Associado não encontrado." }, 404);
        if (vendas.error) console.error("CGS integração: erro ao buscar vendas", vendas.error.message);
        if (sorteios.error) {
          // Sem saber quais prêmios foram recebidos, não dá para tirar os selos usados com segurança.
          console.error("CGS integração: erro ao buscar sorteios", sorteios.error.message);
          return responder({ error: "Não foi possível consultar o CGS." }, 500);
        }

        // Busca somente as mensagens gerais e as do cliente já identificado.
        // Duas consultas limitadas, depois das anteriores, mantêm a leitura pequena.
        const mensagens = await Promise.all([
          supabase.from("configuracoes").select("chave, valor")
            .like("chave", `${prefixoDestinatario({ tipo: "todos" })}%`).order("chave", { ascending: false }).limit(50),
          supabase.from("configuracoes").select("chave, valor")
            .like("chave", `${prefixoDestinatario({ tipo: "pessoa", clienteId: encontrado.id })}%`).order("chave", { ascending: false }).limit(50),
        ]);
        const erroMensagens = mensagens.some((m) => m.error);
        if (erroMensagens) console.error("CGS integração: não foi possível consultar mensagens");
        const disponiveis = mensagensDoCliente(mensagens.flatMap((m) => m.data ?? []), encontrado.id);
        const exclusoes = disponiveis.length > 0 && !erroMensagens
          ? await supabase.from("configuracoes").select("chave")
            .in("chave", disponiveis.map((mensagem) => chaveExclusaoMensagem(encontrado.id, mensagem.id)))
          : { data: [], error: null };
        // Se a leitura das exclusões falhar, não reenviar mensagens que possam ter sido excluídas.
        if (exclusoes.error) console.error("CGS integração: não foi possível consultar exclusões de mensagens");
        return responder({
          ...montarCartela(cliente.data, selos.data ?? [], foto.data?.valor, vendas.data ?? [], sorteios.data ?? []),
          mensagens: erroMensagens || exclusoes.error ? null : mensagensDoCliente(mensagens.flatMap((m) => m.data ?? []), encontrado.id, exclusoes.data ?? []),
        });
      },
    },
  },
});
