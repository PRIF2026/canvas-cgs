import { describe, expect, it } from "vitest";
import { clienteCorrespondeBuscaMensagem, historicoMensagens, mensagensDoCliente, registroMensagem, registroExclusaoMensagem } from "./mensagens";

const cliente = "11111111-1111-4111-8111-111111111111";
const outro = "22222222-2222-4222-8222-222222222222";
const mensagem = { id: "33333333-3333-4333-8333-333333333333", titulo: "Aviso", texto: "Confira sua cartela.", data: "2026-12-26T12:00:00.000Z" };

describe("mensagens destinadas ao Cartela Digital", () => {
  it("não reenvia mensagem geral excluída por um cliente, mas continua enviando aos outros", () => {
    const registros = [registroMensagem({ tipo: "todos" }, mensagem)];
    const exclusoes = [registroExclusaoMensagem(cliente, mensagem.id, "2026-12-26T13:00:00.000Z")];
    expect(mensagensDoCliente(registros, cliente, exclusoes)).toEqual([]);
    expect(mensagensDoCliente(registros, outro, exclusoes)).toEqual([{ ...mensagem, lida: false }]);
    expect(historicoMensagens(registros, { tipo: "todos" })).toEqual([mensagem]);
  });
  it("mantém o envio individual no histórico e permite novas mensagens após uma exclusão", () => {
    const nova = { ...mensagem, id: "44444444-4444-4444-8444-444444444444" };
    const destino = { tipo: "pessoa", clienteId: cliente } as const;
    const registros = [registroMensagem(destino, mensagem), registroMensagem(destino, nova)];
    const exclusao = registroExclusaoMensagem(cliente, mensagem.id, "2026-12-26T13:00:00.000Z");
    expect(JSON.parse(exclusao.valor)).toEqual({ clienteId: cliente, mensagemId: mensagem.id, excluidaEm: "2026-12-26T13:00:00.000Z" });
    expect(mensagensDoCliente(registros, cliente, [exclusao]).map((m) => m.id)).toEqual([nova.id]);
    expect(historicoMensagens(registros, destino)).toHaveLength(2);
    expect(registroExclusaoMensagem(cliente, mensagem.id, "2026-12-27T13:00:00.000Z").chave).toBe(exclusao.chave);
  });
  it("busca clientes por CPF com ou sem pontuação", () => {
    const pessoa = { nome: "Ana", associado: "AS-1", carteira: "CGS-1", cpf: "123.456.789-01" };
    expect(clienteCorrespondeBuscaMensagem(pessoa, "12345678901")).toBe(true);
    expect(clienteCorrespondeBuscaMensagem({ ...pessoa, cpf: "12345678901" }, "123.456.789-01")).toBe(true);
    expect(clienteCorrespondeBuscaMensagem(pessoa, "99999999999")).toBe(false);
    expect(clienteCorrespondeBuscaMensagem({ ...pessoa, cpf: null }, "12345678901")).toBe(false);
  });
  it("mantém a busca por nome, associado e número da cartela", () => {
    const pessoa = { nome: "Ana Teste", associado: "AS-1", carteira: "CGS-1", cpf: null };
    for (const busca of ["ana", "AS-1", "CGS-1", ""]) expect(clienteCorrespondeBuscaMensagem(pessoa, busca)).toBe(true);
    expect(clienteCorrespondeBuscaMensagem(pessoa, "Bruno")).toBe(false);
  });
  it("consulta o histórico de uma pessoa sem incluir mensagens gerais ou de outra pessoa", () => {
    const registros = [registroMensagem({ tipo: "todos" }, mensagem), registroMensagem({ tipo: "pessoa", clienteId: cliente }, mensagem), registroMensagem({ tipo: "pessoa", clienteId: outro }, { ...mensagem, titulo: "Outro" })];
    expect(historicoMensagens(registros, { tipo: "pessoa", clienteId: cliente })).toEqual([mensagem]);
  });
  it("consulta apenas envios para todos e ordena do mais recente para o mais antigo", () => {
    const recente = { ...mensagem, id: "44444444-4444-4444-8444-444444444444", data: "2026-12-27T12:00:00.000Z" };
    const antigo = registroMensagem({ tipo: "todos" }, mensagem);
    const registros = [antigo, registroMensagem({ tipo: "todos" }, recente), registroMensagem({ tipo: "pessoa", clienteId: cliente }, mensagem), antigo, { ...antigo, valor: "inválido" }];
    expect(historicoMensagens(registros, { tipo: "todos" })).toEqual([recente, mensagem]);
    expect(historicoMensagens([], { tipo: "todos" })).toEqual([]);
  });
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