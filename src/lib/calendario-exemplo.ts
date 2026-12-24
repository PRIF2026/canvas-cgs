/** Exemplo embaralhado e fixo: valores únicos, sem mudar ao abrir a página. */
export const EXEMPLO_JANEIRO_2027: Record<number, number> = Object.fromEntries([
  700, 937, 547, 473, 932, 610, 222, 2818, 2591, 1080,
  426, 433, 680, 226, 1053, 639, 2383, 434, 193, 543,
  1450, 393, 786, 351, 2392, 640, 306, 136, 1435, 1427, 2764,
].map((valor, i) => [i + 1, valor]));