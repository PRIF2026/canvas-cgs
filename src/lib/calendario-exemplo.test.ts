import { describe, expect, it } from "vitest";
import { EXEMPLO_JANEIRO_2027 } from "./calendario-exemplo";

describe("exemplo de janeiro de 2027", () => {
  it("divide R$ 30.000,00 pelos 31 dias sem perder centavos", () => {
    const valores = Object.values(EXEMPLO_JANEIRO_2027);
    expect(valores).toHaveLength(31);
    expect(valores.reduce((total, valor) => total + Math.round(valor * 100), 0)).toBe(3000000);
    expect(valores.filter((valor) => valor === 967.75)).toHaveLength(6);
    expect(valores.filter((valor) => valor === 967.74)).toHaveLength(25);
    expect(EXEMPLO_JANEIRO_2027[1]).toBe(967.75);
    expect(EXEMPLO_JANEIRO_2027[31]).toBe(967.74);
  });
});