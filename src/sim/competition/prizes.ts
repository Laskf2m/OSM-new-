// Prêmios em dinheiro (M) e reputação das copas e continentais.
// Calibrado para não inflar o caixa dos grandes ao longo de 20 temporadas (ver calibrate:world).

import type { Club, CompFormat, World } from '../types';
import { leagueMoney, round1 } from '../economy/finance';

interface PrizeTable {
  /** por participar (pago no sorteio da 1ª fase) */
  entry: number;
  /** por vitória/empate na fase de liga ou de grupos */
  win: number;
  draw: number;
  /** por chegar a cada fase de mata-mata (chave = nº de clubes vivos) */
  reach: Record<number, number>;
  champion: number;
  /** multiplica pelo fator econômico da liga do clube (copas nacionais) */
  byLeague: boolean;
  /** reputação ganha pelo campeão */
  rep: number;
}

export const PRIZES: Record<CompFormat, PrizeTable> = {
  ucl: { entry: 8, win: 1.2, draw: 0.4, reach: { 32: 1, 16: 5, 8: 7, 4: 9, 2: 11 }, champion: 10, byLeague: false, rep: 3 },
  lib: { entry: 2, win: 0.4, draw: 0.15, reach: { 16: 1.2, 8: 1.8, 4: 2.5, 2: 3.5 }, champion: 5, byLeague: false, rep: 2 },
  sula: { entry: 0.8, win: 0, draw: 0, reach: { 8: 0.6, 4: 1, 2: 1.5 }, champion: 2.5, byLeague: false, rep: 1 },
  mundial: { entry: 4, win: 0, draw: 0, reach: { 4: 4, 2: 6 }, champion: 10, byLeague: false, rep: 2 },
  copa: { entry: 0.2, win: 0, draw: 0, reach: { 16: 0.3, 8: 0.6, 4: 1, 2: 1.5 }, champion: 2.5, byLeague: true, rep: 1 },
};

/** paga um prêmio a um clube e registra no balanço */
export function payPrize(_world: World, club: Club, format: CompFormat, amount: number): void {
  const v = PRIZES[format].byLeague ? amount * leagueMoney(club) : amount;
  if (v <= 0) return;
  club.cash = round1(club.cash + v);
  club.finance.season.prize += v;
}
