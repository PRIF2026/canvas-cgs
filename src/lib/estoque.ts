export type OperacaoEstoque = "adicionar" | "diminuir";

export function calcularEstoque(atual: number, quantidade: number, operacao: OperacaoEstoque) {
  if (!Number.isSafeInteger(atual) || atual < 0) throw new Error("Estoque atual inválido.");
  if (!Number.isSafeInteger(quantidade) || quantidade <= 0) throw new Error("Informe uma quantidade inteira maior que zero.");
  const novo = operacao === "adicionar" ? atual + quantidade : atual - quantidade;
  if (novo < 0) throw new Error("A quantidade a diminuir não pode superar o estoque atual.");
  if (!Number.isSafeInteger(novo)) throw new Error("Quantidade de estoque inválida.");
  return novo;
}

export function produtoCorresponde(produto: { nome: string; codigo_barras: string | null; marca: string | null; categoria: string | null }, termo: string) {
  const normalizar = (valor: string) => valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const busca = normalizar(termo);
  return busca !== "" && [produto.nome, produto.codigo_barras, produto.marca, produto.categoria]
    .some((valor) => normalizar(valor ?? "").includes(busca));
}