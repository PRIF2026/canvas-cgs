import { z } from "zod";

export const PREFIXO_MENSAGEM = "mensagem:";
export const mensagemSchema = z.object({
  id: z.string().uuid(),
  titulo: z.string().trim().min(1, "Informe o título.").max(200),
  texto: z.string().trim().min(1, "Escreva a mensagem.").max(10000),
  data: z.string().datetime(),
});
export type Mensagem = z.infer<typeof mensagemSchema>;
export type DestinoMensagem = { tipo: "todos" } | { tipo: "pessoa"; clienteId: string };

export const exclusaoMensagemSchema = z.object({
  clienteId: z.string().uuid(),
  mensagemId: z.string().uuid(),
  excluidaEm: z.string().datetime(),
});

export function chaveExclusaoMensagem(clienteId: string, mensagemId: string) {
  return `mensagem_excluida:${z.string().uuid().parse(clienteId)}:${z.string().uuid().parse(mensagemId)}`;
}

export function registroExclusaoMensagem(clienteId: string, mensagemId: string, excluidaEm: string) {
  const exclusao = exclusaoMensagemSchema.parse({ clienteId, mensagemId, excluidaEm });
  return { chave: chaveExclusaoMensagem(clienteId, mensagemId), valor: JSON.stringify(exclusao) };
}

export function clienteCorrespondeBuscaMensagem(cliente: { nome: string; associado: string | null; carteira: string | null; cpf: string | null }, busca: string) {
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const campos = [cliente.nome, cliente.associado ?? "", cliente.carteira ?? "", cliente.cpf ?? ""];
  if (campos.some((campo) => campo.toLocaleLowerCase("pt-BR").includes(termo))) return true;
  const cpfBuscado = termo.replace(/\D/g, "");
  return /^[\d.\-\s]+$/.test(termo) && cpfBuscado.length > 0 && (cliente.cpf ?? "").replace(/\D/g, "").includes(cpfBuscado);
}

export function prefixoDestinatario(destino: DestinoMensagem) {
  if (destino.tipo === "todos") return `${PREFIXO_MENSAGEM}todos:`;
  const id = z.string().uuid().parse(destino.clienteId);
  return `${PREFIXO_MENSAGEM}cliente:${id}:`;
}

export function registroMensagem(destino: DestinoMensagem, mensagem: Mensagem) {
  const validada = mensagemSchema.parse(mensagem);
  return {
    chave: `${prefixoDestinatario(destino)}${validada.data}:${validada.id}`,
    valor: JSON.stringify(validada),
  };
}

/** Histórico de envios do destino exato, sem misturar avisos gerais com individuais. */
export function historicoMensagens(registros: { chave: string; valor: string }[], destino: DestinoMensagem) {
  const prefixo = prefixoDestinatario(destino);
  const mensagens = new Map<string, Mensagem>();
  for (const registro of registros) {
    if (!registro.chave.startsWith(prefixo)) continue;
    try {
      const resultado = mensagemSchema.safeParse(JSON.parse(registro.valor));
      if (resultado.success) mensagens.set(resultado.data.id, resultado.data);
    } catch { /* Ignora registros inválidos no histórico. */ }
  }
  return [...mensagens.values()].sort((a, b) => b.data.localeCompare(a.data));
}

/** Só devolve mensagens de todos ou do cliente identificado pela consulta. */
export function mensagensDoCliente(registros: { chave: string; valor: string }[], clienteId: string, exclusoes: { chave: string }[] = []) {
  const prefixos = [prefixoDestinatario({ tipo: "todos" }), prefixoDestinatario({ tipo: "pessoa", clienteId })];
  const mensagens = new Map<string, Mensagem>();
  for (const registro of registros) {
    if (!prefixos.some((p) => registro.chave.startsWith(p))) continue;
    try {
      const resultado = mensagemSchema.safeParse(JSON.parse(registro.valor));
      if (resultado.success) mensagens.set(resultado.data.id, resultado.data);
    } catch { /* Registro inválido não impede a consulta da cartela. */ }
  }
  const chavesExcluidas = new Set(exclusoes.map((registro) => registro.chave));
  return [...mensagens.values()].filter((mensagem) => !chavesExcluidas.has(chaveExclusaoMensagem(clienteId, mensagem.id)))
    .sort((a, b) => b.data.localeCompare(a.data)).slice(0, 100)
    .map((mensagem) => ({ ...mensagem, lida: false }));
}