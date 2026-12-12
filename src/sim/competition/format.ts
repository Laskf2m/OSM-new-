// Peças genéricas dos formatos de competição: sorteio da fase de liga (suíço), sorteio de grupos,
// pares de mata-mata, vencedor de confronto e tabelas.

import type { Rng } from '../rng';
import type { Competition, Fixture, StandingRow, Tie } from '../types';
import { applyToRow } from './league';

/** nome da fase de mata-mata pelo número de clubes que ainda estão vivos */
export function koStageName(teams: number): string {
  if (teams <= 2) return 'Final';
  if (teams <= 4) return 'Semifinal';
  if (teams <= 8) return 'Quartas de final';
  if (teams <= 16) return 'Oitavas de final';
  if (teams <= 32) return '2ª fase';
  return '1ª fase';
}

/**
 * Fase de liga no estilo da Champions: cada clube faz `rounds` jogos contra adversários diferentes,
 * metade em casa. Parte de `rounds` rodadas do método do círculo e troca clubes de lugar para evitar
 * clubes do mesmo país e equilibrar os potes (2 adversários de cada pote).
 */
export function swissSchedule(
  teams: string[], countryOf: (id: string) => string, potOf: (id: string) => number, rng: Rng, rounds = 8,
): [string, string][][] {
  const n = teams.length;
  if (n % 2 !== 0) throw new Error('fase de liga precisa de número par de clubes');
  // pares de posições das primeiras `rounds` rodadas do círculo
  const pattern: [number, number][][] = [];
  const pos = Array.from({ length: n }, (_, i) => i);
  for (let r = 0; r < Math.min(rounds, n - 1); r++) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < n / 2; i++) pairs.push([pos[i], pos[n - 1 - i]]);
    pattern.push(pairs);
    pos.splice(1, 0, pos.pop()!);
  }
  const pots = Math.max(1, Math.round(n / 9));
  const perPot = Math.min(rounds, n - 1) / pots;
  const perm = rng.shuffle([...teams]);
  const cost = (p: string[]): number => {
    let c = 0;
    const potCount = new Map<string, number[]>();
    for (const t of p) potCount.set(t, new Array(pots).fill(0));
    for (const round of pattern) {
      for (const [i, j] of round) {
        const a = p[i], b = p[j];
        if (countryOf(a) === countryOf(b)) c += 10;
        potCount.get(a)![potOf(b)]++;
        potCount.get(b)![potOf(a)]++;
      }
    }
    for (const counts of potCount.values()) for (const k of counts) c += Math.abs(k - perPot);
    return c;
  };
  let best = cost(perm);
  for (let it = 0; it < 6000 && best > 0; it++) {
    const i = rng.int(0, n - 1), j = rng.int(0, n - 1);
    if (i === j) continue;
    [perm[i], perm[j]] = [perm[j], perm[i]];
    const c = cost(perm);
    if (c <= best) best = c;
    else [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  // mando: quem tem menos jogos em casa recebe; empate → quem jogou fora por último
  const home = new Map<string, number>(perm.map((t) => [t, 0]));
  const lastHome = new Map<string, boolean>();
  return pattern.map((round) => round.map(([i, j]) => {
    const a = perm[i], b = perm[j];
    let h: string;
    if (home.get(a)! !== home.get(b)!) h = home.get(a)! < home.get(b)! ? a : b;
    else if (lastHome.get(a) !== lastHome.get(b)) h = lastHome.get(a) ? b : a;
    else h = rng.chance(0.5) ? a : b;
    const aw = h === a ? b : a;
    home.set(h, home.get(h)! + 1);
    lastHome.set(h, true);
    lastHome.set(aw, false);
    return [h, aw] as [string, string];
  }));
}

/**
 * Sorteio de grupos: clubes já ordenados por força formam potes (um por grupo em cada pote).
 * Evita dois clubes do mesmo país num grupo quando possível (`spread` = países a espalhar).
 */
export function drawGroups(ranked: string[], groupCount: number, countryOf: (id: string) => string, spread: Set<string>, rng: Rng): string[][] {
  const potSize = groupCount;
  let best: string[][] = [];
  let bestClash = Infinity;
  for (let attempt = 0; attempt < 300 && bestClash > 0; attempt++) {
    const groups: string[][] = Array.from({ length: groupCount }, () => []);
    for (let p = 0; p * potSize < ranked.length; p++) {
      const pot = rng.shuffle(ranked.slice(p * potSize, (p + 1) * potSize));
      pot.forEach((club, i) => groups[i].push(club));
    }
    let clash = 0;
    for (const g of groups) {
      const seen = new Map<string, number>();
      for (const c of g) {
        const k = countryOf(c);
        if (!spread.has(k)) continue;
        seen.set(k, (seen.get(k) ?? 0) + 1);
      }
      for (const v of seen.values()) clash += Math.max(0, v - 1);
    }
    if (clash < bestClash) { bestClash = clash; best = groups; }
  }
  return best;
}

/** pares aleatórios; o primeiro de cada par é o cabeça de chave (`better` decide, se informado) */
export function randomPairs(clubs: string[], rng: Rng, better?: (a: string, b: string) => boolean): [string, string][] {
  const s = rng.shuffle([...clubs]);
  const out: [string, string][] = [];
  for (let i = 0; i + 1 < s.length; i += 2) {
    const [x, y] = [s[i], s[i + 1]];
    out.push(better ? (better(x, y) ? [x, y] : [y, x]) : [x, y]);
  }
  return out;
}

/** vencedor de um confronto já jogado (null se faltar jogo) */
export function tieWinner(tie: Tie, fixtures: Record<string, Fixture>): string | null {
  const fs = tie.fixtureIds.map((id) => fixtures[id]);
  if (fs.some((f) => !f || !f.played)) return null;
  if (fs.length === 1) {
    const f = fs[0];
    if (f.hg! > f.ag!) return f.home;
    if (f.ag! > f.hg!) return f.away;
    return (f.hp ?? 0) > (f.ap ?? 0) ? f.home : f.away;
  }
  // ida: b manda; volta: a manda
  const [l1, l2] = fs;
  const aGoals = l1.ag! + l2.hg!;
  const bGoals = l1.hg! + l2.ag!;
  if (aGoals !== bGoals) return aGoals > bGoals ? tie.a : tie.b;
  return (l2.hp ?? 0) > (l2.ap ?? 0) ? l2.home : l2.away;
}

/** placar agregado do confronto do ponto de vista de a e b */
export function tieAggregate(tie: Tie, fixtures: Record<string, Fixture>): [number, number] | null {
  const fs = tie.fixtureIds.map((id) => fixtures[id]).filter((f) => f?.played);
  if (fs.length === 0) return null;
  let a = 0, b = 0;
  for (const f of fs) {
    if (f.home === tie.a) { a += f.hg!; b += f.ag!; } else { a += f.ag!; b += f.hg!; }
  }
  return [a, b];
}

/** registra um resultado numa tabela qualquer (liga, fase de liga ou grupo) */
export function recordToTable(table: StandingRow[], f: Fixture): void {
  const h = table.find((r) => r.club === f.home);
  const a = table.find((r) => r.club === f.away);
  if (!h || !a || f.hg === undefined || f.ag === undefined) return;
  applyToRow(h, f.hg, f.ag);
  applyToRow(a, f.ag, f.hg);
}

/** competição "de mentira" com a tabela de um grupo, para reaproveitar sortTable */
export function groupAsCompetition(comp: Competition, gi: number, fixtures: Record<string, Fixture>): Competition {
  const g = comp.groups![gi];
  return { ...comp, table: g.table, clubs: g.clubs, fixtureIds: comp.fixtureIds.filter((id) => fixtures[id]?.group === gi) };
}
