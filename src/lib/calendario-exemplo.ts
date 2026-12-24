/** Divide em centavos para manter o total exato, distribuindo a sobra nos primeiros dias. */
export function dividirValorPorDias(valor: number, dias: number): Record<number, number> {
  const centavos = Math.round(valor * 100);
  const base = Math.floor(centavos / dias);
  const sobra = centavos % dias;
  return Object.fromEntries(Array.from({ length: dias }, (_, i) => [i + 1, (base + (i < sobra ? 1 : 0)) / 100]));
}

export const EXEMPLO_JANEIRO_2027 = dividirValorPorDias(30000, 31);