import { beforeEach, describe, expect, it, vi } from "vitest";
import { registroMensagem, chaveExclusaoMensagem } from "./mensagens";

const banco = vi.hoisted(() => ({
  tabelas: {} as Record<string, Record<string, unknown>[]>,
  falharExclusoes: false,
  falharGravacao: false,
}));

vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (opcoes: unknown) => opcoes }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: (tabela: string) => {
      let filtros: ((linha: Record<string, unknown>) => boolean)[] = [];
      let unica = false;
      let gravacao: Record<string, unknown> | null = null;
      let ignorarDuplicados = false;
      let consultaExclusoes = false;
      const consulta = {
        select: () => consulta,
        not: (campo: string) => { filtros.push((linha) => linha[campo] != null); return consulta; },
        eq: (campo: string, valor: string) => { filtros.push((linha) => linha[campo] === valor); return consulta; },
        like: (campo: string, valor: string) => {
          const padrao = new RegExp(`^${valor.replace(/%/g, ".*")}$`);
          filtros.push((linha) => padrao.test(String(linha[campo]))); return consulta;
        },
        in: (campo: string, valores: string[]) => {
          consultaExclusoes = valores.some((valor) => valor.startsWith("mensagem_excluida:"));
          filtros.push((linha) => valores.includes(String(linha[campo]))); return consulta;
        },
        range: () => consulta,
        order: () => consulta,
        limit: () => consulta,
        single: () => { unica = true; return consulta; },
        maybeSingle: () => { unica = true; return consulta; },
        upsert: (registro: Record<string, unknown>, opcoes: { ignoreDuplicates?: boolean }) => {
          gravacao = registro; ignorarDuplicados = !!opcoes.ignoreDuplicates; return consulta;
        },
        then: (resolve: (resultado: unknown) => unknown) => {
          if ((consultaExclusoes && banco.falharExclusoes) || (gravacao && banco.falharGravacao)) {
            return Promise.resolve({ data: null, error: { message: "Falha simulada" } }).then(resolve);
          }
          const linhas = banco.tabelas[tabela] ?? [];
          if (gravacao && !(ignorarDuplicados && linhas.some((linha) => linha["chave"] === gravacao?.["chave"]))) linhas.push(gravacao);
          const resultado = linhas.filter((linha) => filtros.every((filtro) => filtro(linha)));
          return Promise.resolve({ data: unica ? resultado[0] ?? null : resultado, error: null }).then(resolve);
        },
      };
      return consulta;
    },
  }),
}));

import { Route } from "../routes/api/public/cartela";
const rota = Route as unknown as { server: { handlers: { POST: (contexto: { request: Request }) => Promise<Response> } } };
const clienteId = "11111111-1111-4111-8111-111111111111";
const outroId = "22222222-2222-4222-8222-222222222222";
const mensagem = { id: "33333333-3333-4333-8333-333333333333", titulo: "Aviso", texto: "Confira sua cartela.", data: "2026-12-26T12:00:00.000Z" };
const acesso = { telefone: "11999999999", cpf: "12345678901" };
const outroAcesso = { telefone: "11888888888", cpf: "98765432100" };
const pedir = (corpo: unknown) => rota.server.handlers.POST({ request: new Request("http://localhost/api/public/cartela", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
}) });

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "teste-simulado");
  banco.falharExclusoes = false;
  banco.falharGravacao = false;
  banco.tabelas = {
    clientes: [
      { id: clienteId, ...acesso, nome: "Ana", pontos: 0, programada: false },
      { id: outroId, ...outroAcesso, nome: "Bruno", pontos: 0, programada: false },
    ],
    configuracoes: [registroMensagem({ tipo: "todos" }, mensagem)],
    selos_cliente: [], vendas: [], sorteios: [],
  };
});

describe("registro de exclusão na consulta pública", () => {
  it("registra a primeira exclusão, mantém o original e não reenvia somente ao cliente que excluiu", async () => {
    expect((await (await pedir(acesso)).json()).mensagens).toHaveLength(1);
    const corpo = { ...acesso, acao: "excluir_mensagem", mensagem_id: mensagem.id, cliente_id: outroId };
    expect((await pedir(corpo)).status).toBe(200);
    const chave = chaveExclusaoMensagem(clienteId, mensagem.id);
    const primeira = banco.tabelas["configuracoes"]?.find((linha) => linha["chave"] === chave);
    expect(primeira).toBeDefined();
    expect((await pedir(corpo)).status).toBe(200);
    expect(banco.tabelas["configuracoes"]).toHaveLength(2);
    expect(banco.tabelas["configuracoes"]?.find((linha) => linha["chave"] === chave)).toEqual(primeira);
    expect((await (await pedir(acesso)).json()).mensagens).toEqual([]);
    expect((await (await pedir(outroAcesso)).json()).mensagens).toHaveLength(1);
    expect(banco.tabelas["configuracoes"]?.[0]).toEqual(registroMensagem({ tipo: "todos" }, mensagem));
  });

  it("não permite excluir mensagem de outra pessoa ou registrar com acesso inválido", async () => {
    banco.tabelas["configuracoes"] = [registroMensagem({ tipo: "pessoa", clienteId: outroId }, mensagem)];
    expect((await pedir({ ...acesso, acao: "excluir_mensagem", mensagem_id: mensagem.id })).status).toBe(404);
    expect((await pedir({ ...acesso, cpf: "00000000000", acao: "excluir_mensagem", mensagem_id: mensagem.id })).status).toBe(404);
    expect((await pedir({ ...acesso, acao: "excluir_mensagem" })).status).toBe(400);
    expect(banco.tabelas["configuracoes"]).toHaveLength(1);
  });

  it("não confirma uma exclusão que falhou nem reenvia quando não consegue ler as exclusões", async () => {
    banco.falharGravacao = true;
    expect((await pedir({ ...acesso, acao: "excluir_mensagem", mensagem_id: mensagem.id })).status).toBe(500);
    expect(banco.tabelas["configuracoes"]).toHaveLength(1);
    banco.falharExclusoes = true;
    expect((await (await pedir(acesso)).json()).mensagens).toBeNull();
  });
});