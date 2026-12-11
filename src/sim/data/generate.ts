// Geração procedural de jogadores e managers.

import type { Rng } from '../rng';
import type { Personality, Player, Pos, SeasonStats } from '../types';
import { playerValue, playerWage } from '../player/value';

export type NamePools = Record<string, { nomes: string[]; sobrenomes: string[] }>;
export type CountryInfo = Record<string, { iso: string; nomes: string }>;

export function emptyStats(): SeasonStats {
  return { apps: 0, starts: 0, goals: 0, assists: 0, ratingSum: 0, yellows: 0, reds: 0, cleanSheets: 0, saves: 0, tackles: 0, motm: 0, minutes: 0 };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** atributos secundários coerentes com a posição, a partir do principal */
export function secondaryAttrs(rng: Rng, pos: Pos, main: number): { ata: number; def: number; med: number } {
  const f = (lo: number, hi: number) => Math.round(main * rng.range(lo, hi));
  const r = (lo: number, hi: number) => rng.int(lo, hi);
  switch (pos) {
    case 'GL': return { def: main, ata: r(6, 12), med: r(15, 30) };
    case 'ZC': return { def: main, ata: r(10, 22), med: f(0.54, 0.65) };
    case 'ZD': case 'ZE': return { def: main, ata: r(25, 45), med: f(0.62, 0.74) };
    case 'VOL': return { med: main, def: f(0.82, 0.92), ata: f(0.45, 0.6) };
    case 'MC': return { med: main, def: f(0.66, 0.8), ata: f(0.62, 0.76) };
    case 'MEI': return { med: main, ata: f(0.82, 0.95), def: f(0.45, 0.6) };
    case 'PD': case 'PE': return { ata: main, med: f(0.6, 0.72), def: r(18, 32) };
    case 'AT': return { ata: main, med: f(0.5, 0.62), def: r(10, 20) };
  }
}

/** potencial a partir da idade (o quanto ainda pode crescer) */
export function rollPotential(rng: Rng, age: number, current: number, max: number): number {
  let g: number;
  if (age <= 18) g = rng.normal(12, 4);
  else if (age <= 20) g = rng.normal(9, 3.5);
  else if (age <= 22) g = rng.normal(6, 3);
  else if (age <= 24) g = rng.normal(3.5, 2);
  else if (age <= 26) g = rng.normal(1.5, 1.5);
  else g = rng.range(0, 1);
  return clamp(Math.round(current + Math.max(0, g)), current, Math.max(current, max));
}

export function randomName(rng: Rng, pools: NamePools, group: string): string {
  const pool = pools[group] ?? pools.en;
  const first = rng.pick(pool.nomes);
  const last = rng.pick(pool.sobrenomes);
  return `${first} ${last}`;
}

export interface GenPlayerOpts {
  id: number;
  pos: Pos;
  main: number;
  age: number;
  nationality: string;
  clubId: string | null;
  season: number;
  potMax: number;
}

export function makePlayer(
  rng: Rng,
  o: GenPlayerOpts,
  name: string,
  attrs?: { ata: number; def: number; med: number },
  real = false,
): Player {
  const a = attrs ?? secondaryAttrs(rng, o.pos, o.main);
  const p: Player = {
    id: o.id, name, age: o.age, nationality: o.nationality, pos: o.pos,
    ata: clamp(Math.round(a.ata), 1, 99), def: clamp(Math.round(a.def), 1, 99), med: clamp(Math.round(a.med), 1, 99),
    potential: 0, fitness: 100, morale: 60 + rng.int(0, 15), form: [],
    injury: null, suspension: 0, yellowAcc: {}, clubId: o.clubId, shirt: 0,
    contractUntil: o.season + rng.int(1, 5), wage: 0, value: 0, real,
    injuryProne: Math.round(rng.range(0.1, 0.9) * 100) / 100,
    seasonGain: 0,
    stats: emptyStats(), history: [],
  };
  const cur = p[o.pos === 'GL' || o.pos === 'ZC' || o.pos === 'ZD' || o.pos === 'ZE' ? 'def' : o.pos === 'VOL' || o.pos === 'MC' || o.pos === 'MEI' ? 'med' : 'ata'];
  p.potential = rollPotential(rng, o.age, cur, o.potMax);
  p.value = playerValue(p);
  p.wage = playerWage(p.value);
  return p;
}

/** idade de um jogador gerado para completar elenco */
export function fillerAge(rng: Rng): number {
  const w = [2, 3, 4, 5, 6, 7, 7, 7, 7, 6, 6, 5, 5, 4, 3, 3, 2, 2]; // 17..34
  return 17 + rng.weighted(w);
}

export const SQUAD_TEMPLATE: Record<Pos, number> = {
  GL: 3, ZC: 4, ZD: 2, ZE: 2, VOL: 2, MC: 3, MEI: 2, PD: 2, PE: 2, AT: 3,
};

const PERSONALITIES: Personality[] = ['formador', 'gastador', 'defensivo', 'ofensivo', 'equilibrado'];

export function rollPersonality(rng: Rng, reputation: number): Personality {
  const big = reputation >= 82;
  const w = big ? [1, 4, 1, 3, 3] : reputation < 65 ? [4, 1, 3, 2, 3] : [3, 2, 2, 2, 4];
  return PERSONALITIES[rng.weighted(w)];
}

const SHIRTS: Record<Pos, number[]> = {
  GL: [1, 13, 12, 31, 25],
  ZD: [2, 22, 24, 32],
  ZE: [3, 21, 26, 35],
  ZC: [4, 5, 15, 6, 16, 28, 33],
  VOL: [6, 8, 18, 14, 36],
  MC: [8, 14, 16, 20, 23, 30],
  MEI: [10, 19, 23, 17, 27],
  PD: [7, 11, 17, 27, 37],
  PE: [11, 7, 19, 29, 38],
  AT: [9, 19, 29, 30, 39, 18],
};

/** distribui números de camisa únicos (melhores primeiro) */
export function assignShirts(players: Player[], ovrOf: (p: Player) => number): void {
  const used = new Set<number>();
  const sorted = [...players].sort((a, b) => ovrOf(b) - ovrOf(a));
  for (const p of sorted) {
    let n = SHIRTS[p.pos].find((x) => !used.has(x));
    if (n === undefined) {
      n = 40;
      while (used.has(n)) n++;
    }
    used.add(n);
    p.shirt = n;
  }
}
