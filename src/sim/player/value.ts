import type { Player } from '../types';
import { ovr } from './ratings';

const AGE_FACTOR: [number, number][] = [
  [16, 1.25], [19, 1.3], [21, 1.25], [23, 1.15], [25, 1.05], [27, 1.0], [28, 0.92],
  [29, 0.85], [30, 0.75], [31, 0.62], [32, 0.5], [33, 0.4], [34, 0.3], [36, 0.2], [40, 0.1],
];

function ageFactor(age: number): number {
  for (let i = 1; i < AGE_FACTOR.length; i++) {
    if (age <= AGE_FACTOR[i][0]) {
      const [a0, f0] = AGE_FACTOR[i - 1];
      const [a1, f1] = AGE_FACTOR[i];
      return f0 + ((Math.max(age, a0) - a0) / (a1 - a0)) * (f1 - f0);
    }
  }
  return AGE_FACTOR[AGE_FACTOR.length - 1][1];
}

/**
 * Valor de mercado em milhões. Fórmula fechada (não depende do mercado), o que
 * evita inflação ao longo das temporadas.
 * Escala: overall 80 (27 anos) ≈ 10M; 85 ≈ 23M; 90 ≈ 55M; 92 ≈ 77M; 70 ≈ 1,8M.
 */
export function playerValue(p: Pick<Player, 'pos' | 'ata' | 'def' | 'med' | 'age' | 'potential'>): number {
  const o = ovr(p);
  let v = 10 * Math.exp(0.17 * (o - 80));
  v *= ageFactor(p.age);
  if (p.age <= 24) v *= 1 + 0.04 * Math.max(0, p.potential - o);
  if (p.pos === 'GL') v *= 0.75;
  return roundMoney(Math.max(0.05, v));
}

/** salário anual (M): ~9% do valor, com piso */
export function playerWage(value: number): number {
  return roundMoney(Math.max(0.05, value * 0.09));
}

export function roundMoney(v: number): number {
  if (v >= 10) return Math.round(v * 10) / 10;
  return Math.round(v * 100) / 100;
}
