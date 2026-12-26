import { describe, expect, it } from "vitest";
import { mensagensDoCliente, registroMensagem } from "./mensagens";

const cliente = "11111111-1111-4111-8111-111111111111";
const outro = "22222222-2222-4222-8222-222222222222";
const mensagem = { id: "33333333-3333-4333-8333-333333333333", titulo: "Aviso", texto: "Confira sua cartela.", data: "2026-12-26T12:00:00.000Z" };

describe("mensagens destinadas ao Cartela Digital", () => {
  it("entrega mensagem individual apenas ao cliente selecionado", () => {
    const registro = registroMensagem({ tipo: "pessoa", clienteId: cliente }, mensagem);
    expect(mensagensDoCliente([registro], cliente)).toEqual([{ ...mensagem, lida: false }]);
    expect(mensagensDoCliente([registro], outro)).toEqual([]);
  });
  it("entrega mensagens de todos aos dois clientes", () => {
    const registro = registroMensagem({ tipo: "todos" }, mensagem);
    for (const id of [cliente, outro]) expect(mensagensDoCliente([registro], id)).toEqual([{ ...mensagem, lida: false }]);
  });
  it("não permite mensagem vazia nem destinatário individual ausente", () => {
    expect(() => registroMensagem({ tipo: "todos" }, { ...mensagem, texto: "  " })).toThrow();
    expect(() => registroMensagem({ tipo: "pessoa", clienteId: "" }, mensagem)).toThrow();
  });
  it("ignora dados inválidos e mantém mensagens mais recentes primeiro, sem duplicar", () => {
    const antigo = registroMensagem({ tipo: "todos" }, mensagem);
    const recente = registroMensagem({ tipo: "pessoa", clienteId: cliente }, { ...mensagem, id: "44444444-4444-4444-8444-444444444444", data: "2026-12-27T12:00:00.000Z" });
    expect(mensagensDoCliente([antigo, recente, antigo, { ...antigo, valor: "inválido" }], cliente).map((m) => m.data))
      .toEqual(["2026-12-27T12:00:00.000Z", mensagem.data]);
  });
});