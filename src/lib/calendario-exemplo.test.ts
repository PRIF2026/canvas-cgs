import { describe, expect, it } from "vitest";
import { EXEMPLO_JANEIRO_2027 } from "./calendario-exemplo";

describe("exemplo de janeiro de 2027", () => {
  it("mantém R$ 30.000,00 distribuídos pelos 31 dias", () => {
    const valores = Object.values(EXEMPLO_JANEIRO_2027);
    expect(valores).toHaveLength(31);
    expect(valores.reduce((total, valor) => total + Math.round(valor * 100), 0)).toBe(3000000);
  });
  it("nunca repete um valor entre os dias", () => {
    expect(new Set(Object.values(EXEMPLO_JANEIRO_2027)).size).toBe(31);
  });
  it("inclui vários dias acima de R$ 2.000,00", () => {
    expect(Object.values(EXEMPLO_JANEIRO_2027).filter((valor) => valor > 2000).length).toBeGreaterThan(1);
  });
  it("inclui vários dias abaixo de R$ 1.000,00 e acima de R$ 500,00", () => {
    expect(Object.values(EXEMPLO_JANEIRO_2027).filter((valor) => valor < 1000 && valor >= 500).length).toBeGreaterThan(1);
  });
  it("inclui vários dias abaixo de R$ 500,00", () => {
    expect(Object.values(EXEMPLO_JANEIRO_2027).filter((valor) => valor > 0 && valor < 500).length).toBeGreaterThan(1);
  });
});