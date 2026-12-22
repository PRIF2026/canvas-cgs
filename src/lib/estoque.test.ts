import { describe, expect, it } from "vitest";
import { calcularEstoque, produtoCorresponde } from "./estoque";

describe("controle de estoque", () => {
  it("adiciona a quantidade ao estoque atual", () => {
    expect(calcularEstoque(10, 5, "adicionar")).toBe(15);
  });
  it("diminui a quantidade e permite zerar o estoque", () => {
    expect(calcularEstoque(10, 3, "diminuir")).toBe(7);
    expect(calcularEstoque(10, 10, "diminuir")).toBe(0);
  });
  it("não permite estoque negativo nem quantidades inválidas", () => {
    expect(() => calcularEstoque(2, 3, "diminuir")).toThrow();
    for (const quantidade of [0, -1, 1.5, NaN]) expect(() => calcularEstoque(10, quantidade, "adicionar")).toThrow();
  });
  it("localiza por nome, código de barras, marca ou categoria", () => {
    const produto = { nome: "Sabonete Líquido", codigo_barras: "789123456", marca: "Marca Exemplo", categoria: "Higiene" };
    for (const termo of ["liquido", "789123", "marca exemplo", "HIGIENE"]) expect(produtoCorresponde(produto, termo)).toBe(true);
    expect(produtoCorresponde(produto, "perfume")).toBe(false);
    expect(produtoCorresponde(produto, " ")).toBe(false);
  });
});