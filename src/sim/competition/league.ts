import type { Rng } from '../rng';
import type { Competition, Fixture, StandingRow, TiebreakKey } from '../types';

/**
 * Tabela de pontos corridos (turno e returno), método do círculo.
 * Retorna rodadas → pares [mandante, visitante]. Cada clube tem n-1 jogos em casa.
 */
export function roundRobin(clubIds: string[], rng: Rng, double = true): [string, string][][] {
  const teams = rng.shuffle([...clubIds]);
  if (teams.length % 2 === 1) teams.push('__folga__');
  const n = teams.length;
  const homeCount = new Map<string, number>(teams.map((t) => [t, 0]));
  const lastHome = new Map<string, boolean>();
  const first: [string, string][][] = [];
  const arr = [...teams];
  for (let r = 0; r < n - 1; r++) {
    const round: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const t1 = arr[i];
      const t2 = arr[n - 1 - i];
      if (t1 === '__folga__' || t2 === '__folga__') continue;
      // quem jogou fora na rodada anterior tem prioridade de mando; depois, quem tem menos jogos em casa
      const l1 = lastHome.get(t1);
      const l2 = lastHome.get(t2);
      let home: string;
      if (l1 === false && l2 !== false) home = t1;
      else if (l2 === false && l1 !== false) home = t2;
      else home = (homeCount.get(t1)! <= homeCount.get(t2)!) ? t1 : t2;
      const away = home === t1 ? t2 : t1;
      homeCount.set(home, homeCount.get(home)! + 1);
      lastHome.set(home, true);
      lastHome.set(away, false);
      round.push([home, away]);
    }
    first.push(round);
    // rotação: fixa arr[0], gira o resto
    arr.splice(1, 0, arr.pop()!);
  }
  if (!double) return first;
  const second = first.map((round) => round.map(([h, a]) => [a, h] as [string, string]));
  return [...first, ...second];
}

export function emptyRow(club: string): StandingRow {
  return { club, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
}

export function applyToRow(row: StandingRow, gf: number, ga: number): void {
  row.p++;
  row.gf += gf;
  row.ga += ga;
  const r: 'V' | 'E' | 'D' = gf > ga ? 'V' : gf === ga ? 'E' : 'D';
  if (r === 'V') { row.w++; row.pts += 3; } else if (r === 'E') { row.d++; row.pts += 1; } else row.l++;
  row.form.push(r);
  if (row.form.length > 5) row.form.shift();
}

/** registra o resultado de uma partida de liga na tabela */
export function recordLeagueResult(comp: Competition, f: Fixture): void {
  const h = comp.table.find((r) => r.club === f.home);
  const a = comp.table.find((r) => r.club === f.away);
  if (!h || !a || f.hg === undefined || f.ag === undefined) return;
  applyToRow(h, f.hg, f.ag);
  applyToRow(a, f.ag, f.hg);
}

function cmpBasic(a: StandingRow, b: StandingRow, key: TiebreakKey): number {
  switch (key) {
    case 'pts': return b.pts - a.pts;
    case 'v': return b.w - a.w;
    case 'sg': return (b.gf - b.ga) - (a.gf - a.ga);
    case 'gp': return b.gf - a.gf;
    default: return 0;
  }
}

/** ordena a tabela pelos critérios da liga; 'cd' = confronto direto entre os empatados */
export function sortTable(comp: Competition, fixtures: Record<string, Fixture>): StandingRow[] {
  const keys = comp.tiebreak.length ? comp.tiebreak : (['pts', 'sg', 'gp'] as TiebreakKey[]);
  const rows = [...comp.table];
  const played = comp.fixtureIds.map((id) => fixtures[id]).filter((f) => f && f.played);
  const h2hPts = (club: string, group: Set<string>) => {
    let pts = 0, gd = 0;
    for (const f of played) {
      if (!group.has(f.home) || !group.has(f.away)) continue;
      if (f.home === club) { pts += f.hg! > f.ag! ? 3 : f.hg === f.ag ? 1 : 0; gd += f.hg! - f.ag!; }
      if (f.away === club) { pts += f.ag! > f.hg! ? 3 : f.hg === f.ag ? 1 : 0; gd += f.ag! - f.hg!; }
    }
    return pts * 1000 + gd;
  };
  rows.sort((a, b) => {
    for (const k of keys) {
      if (k === 'cd') {
        if (a.pts !== b.pts) continue;
        const group = new Set(rows.filter((r) => r.pts === a.pts).map((r) => r.club));
        const d = h2hPts(b.club, group) - h2hPts(a.club, group);
        if (d !== 0) return d;
      } else {
        const d = cmpBasic(a, b, k);
        if (d !== 0) return d;
      }
    }
    return a.club < b.club ? -1 : 1;
  });
  return rows;
}
