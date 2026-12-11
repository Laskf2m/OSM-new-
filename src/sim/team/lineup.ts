import type { FormationId, Player, Sector } from '../types';
import { FORMATIONS, FORMATION_IDS, SECTOR_OF } from './formations';
import { effectiveRating, isAvailable, ovr, slotRating } from '../player/ratings';

export interface LineupResult {
  formation: FormationId;
  lineup: number[];
  bench: number[];
  score: number;
}

/**
 * Escala os melhores 11 para a formação: escolhe repetidamente o melhor par
 * (jogador, slot) ainda livre. `useCondition` considera CF/moral/forma.
 */
export function bestLineup(players: Player[], formation: FormationId, useCondition = true): LineupResult {
  const slots = FORMATIONS[formation];
  const avail = players.filter(isAvailable);
  const lineup: number[] = new Array(slots.length).fill(-1);
  const usedP = new Set<number>();
  const scores: { pi: number; si: number; v: number }[] = [];
  for (let pi = 0; pi < avail.length; pi++) {
    const p = avail[pi];
    for (let si = 0; si < slots.length; si++) {
      const v = useCondition ? effectiveRating(p, slots[si].pos) : slotRating(p, slots[si].pos);
      scores.push({ pi, si, v });
    }
  }
  scores.sort((a, b) => b.v - a.v);
  let score = 0;
  let filled = 0;
  for (const sc of scores) {
    if (filled === slots.length) break;
    if (lineup[sc.si] !== -1 || usedP.has(sc.pi)) continue;
    lineup[sc.si] = avail[sc.pi].id;
    usedP.add(sc.pi);
    score += sc.v;
    filled++;
  }
  const starters = new Set(lineup);
  const rest = avail.filter((p) => !starters.has(p.id)).sort((a, b) => ovr(b) - ovr(a));
  const bench: number[] = [];
  const gk = rest.find((p) => p.pos === 'GL');
  if (gk) bench.push(gk.id);
  for (const p of rest) {
    if (bench.length >= 9) break;
    if (p !== gk) bench.push(p.id);
  }
  return { formation, lineup, bench, score };
}

/** testa todas as formações e devolve a de maior soma (com viés opcional por formação) */
export function bestFormation(
  players: Player[],
  bias: Partial<Record<FormationId, number>> = {},
  allowed: FormationId[] = FORMATION_IDS,
): LineupResult {
  let best: LineupResult | null = null;
  for (const f of allowed) {
    const r = bestLineup(players, f);
    const adj = r.score * (1 + (bias[f] ?? 0));
    if (!best || adj > best.score * (1 + (bias[best.formation] ?? 0))) best = r;
  }
  return best!;
}

export interface TeamRatings {
  GOL: number;
  DEF: number;
  MEI: number;
  ATA: number;
  overall: number;
}

/** overall por setor (como no print: Gol, Zag, Mei, Ata e Time) — sem condição física */
export function teamRatings(byId: Record<number, Player>, formation: FormationId, lineup: number[]): TeamRatings {
  const slots = FORMATIONS[formation];
  const sum: Record<Sector, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
  const cnt: Record<Sector, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
  let total = 0;
  let n = 0;
  slots.forEach((sl, i) => {
    const p = byId[lineup[i]];
    const sec = SECTOR_OF[sl.pos];
    const v = p ? slotRating(p, sl.pos) : 0;
    sum[sec] += v;
    cnt[sec]++;
    total += v;
    n++;
  });
  const avg = (k: Sector) => (cnt[k] ? Math.round(sum[k] / cnt[k]) : 0);
  return { GOL: avg('GOL'), DEF: avg('DEF'), MEI: avg('MEI'), ATA: avg('ATA'), overall: Math.round(total / n) };
}
