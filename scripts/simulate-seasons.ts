// Simula várias temporadas sem jogador humano e imprime indicadores de estabilidade do mundo.
// Uso: npm run calibrate:world -- [temporadas=20] [seed=2026]
import { loadRawData } from './node-data';
import { createWorld } from '../src/sim/data/build';
import { advanceDay, isSeasonOver } from '../src/sim/world';
import { startNextSeason } from '../src/sim/season/endOfSeason';
import { teamRatings } from '../src/sim/team/lineup';
import { ovr } from '../src/sim/player/ratings';
import { sortTable } from '../src/sim/competition/league';
import type { World } from '../src/sim/types';

export interface SeasonStatsRow {
  season: number;
  champions: Record<string, string>;
  leagueOvr: Record<string, { avg: number; top: number; bottom: number }>;
  cash: { avg: number; min: number; max: number; negative: number };
  transfers: number;
  fees: number;
  ages: number[];
  players: number;
  over85: number;
  over80: number;
  maxOver85Club: { club: string; n: number };
  ms: number;
}

export function snapshot(w: World, ms: number, transfers: number, fees: number, champions: Record<string, string>): SeasonStatsRow {
  const leagueOvr: SeasonStatsRow['leagueOvr'] = {};
  for (const lg of w.leagues) {
    const o = lg.clubIds.map((id) => teamRatings(w.players, w.clubs[id].tactics.formation, w.clubs[id].lineup).overall);
    leagueOvr[lg.id] = { avg: o.reduce((a, b) => a + b, 0) / o.length, top: Math.max(...o), bottom: Math.min(...o) };
  }
  const clubs = Object.values(w.clubs);
  const cash = clubs.map((c) => c.cash);
  const players = Object.values(w.players).filter((p) => p.clubId);
  const ages = [0, 0, 0, 0, 0];
  for (const p of players) ages[p.age <= 20 ? 0 : p.age <= 24 ? 1 : p.age <= 29 ? 2 : p.age <= 33 ? 3 : 4]++;
  const per85 = new Map<string, number>();
  for (const p of players) if (ovr(p) >= 85) per85.set(p.clubId!, (per85.get(p.clubId!) ?? 0) + 1);
  const maxC = [...per85.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['-', 0];
  return {
    season: w.season, champions, leagueOvr,
    cash: { avg: cash.reduce((a, b) => a + b, 0) / cash.length, min: Math.min(...cash), max: Math.max(...cash), negative: cash.filter((c) => c < 0).length },
    transfers, fees, ages: ages.map((a) => a / players.length), players: players.length,
    over85: players.filter((p) => ovr(p) >= 85).length, over80: players.filter((p) => ovr(p) >= 80).length,
    maxOver85Club: { club: w.clubs[maxC[0]]?.name ?? '-', n: maxC[1] }, ms,
  };
}

export function runSeasons(n: number, seed: number, log = true): { world: World; rows: SeasonStatsRow[] } {
  const w = createWorld(loadRawData(), { seed });
  const rows: SeasonStatsRow[] = [];
  const short = (id: string) => w.clubs[id]?.name ?? id;
  if (log) {
    const s0 = snapshot(w, 0, 0, 0, {});
    console.log(`Início: ${s0.players} jogadores, ${s0.over85} com 85+, ${s0.over80} com 80+, caixa médio ${s0.cash.avg.toFixed(1)}M`);
    console.log('Overall médio por liga: ' + Object.entries(s0.leagueOvr).map(([k, v]) => `${k} ${v.avg.toFixed(1)} (${v.bottom}–${v.top})`).join(' | '));
  }
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    while (!isSeasonOver(w)) advanceDay(w);
    const champions: Record<string, string> = {};
    for (const c of Object.values(w.competitions)) if (c.kind === 'league') champions[c.id] = sortTable(c, w.fixtures)[0].club;
    const cups: Record<string, string> = {};
    for (const id of ['UCL', 'LIB', 'SULA', 'MUNDIAL']) if (w.competitions[id]?.champion) cups[id] = w.competitions[id].champion!;
    const season = w.season;
    const hist = w.market.history.filter((h) => h.season === season);
    const transfers = w.market.countBySeason[season] ?? 0;
    const fees = hist.reduce((a, h) => a + h.fee, 0);
    startNextSeason(w);
    const row = snapshot(w, performance.now() - t0, transfers, fees, champions);
    row.season = season;
    rows.push(row);
    if (log) {
      console.log(`\n=== ${season}/${String(season + 1).slice(2)}  (${(row.ms / 1000).toFixed(1)} s)`);
      console.log('Campeões: ' + Object.entries(champions).map(([k, v]) => `${k} ${short(v)}`).join(' | '));
      console.log('Continentais: ' + Object.entries(cups).map(([k, v]) => `${k} ${short(v)}`).join(' | '));
      console.log('Overall médio por liga: ' + Object.entries(row.leagueOvr).map(([k, v]) => `${k} ${v.avg.toFixed(1)} (${v.bottom}–${v.top})`).join(' | '));
      console.log(`Caixa por clube: médio ${row.cash.avg.toFixed(1)}M, mín ${row.cash.min.toFixed(1)}M, máx ${row.cash.max.toFixed(1)}M, negativos ${row.cash.negative}`);
      console.log(`Transferências: ${transfers} (${fees.toFixed(0)}M em taxas) | jogadores ${row.players} | 85+: ${row.over85} | 80+: ${row.over80} | mais 85+ num clube: ${row.maxOver85Club.club} (${row.maxOver85Club.n})`);
      console.log(`Idades: ≤20 ${(100 * row.ages[0]).toFixed(0)}% | 21–24 ${(100 * row.ages[1]).toFixed(0)}% | 25–29 ${(100 * row.ages[2]).toFixed(0)}% | 30–33 ${(100 * row.ages[3]).toFixed(0)}% | 34+ ${(100 * row.ages[4]).toFixed(0)}%`);
    }
  }
  if (log) {
    console.log('\n=== Títulos por clube em ' + n + ' temporadas');
    for (const lg of w.leagues) {
      const count = new Map<string, number>();
      for (const r of rows) count.set(r.champions[lg.id], (count.get(r.champions[lg.id]) ?? 0) + 1);
      console.log(`${lg.name}: ` + [...count.entries()].sort((a, b) => b[1] - a[1]).map(([c, k]) => `${short(c)} ${k}`).join(', '));
    }
  }
  return { world: w, rows };
}

if (process.argv[1]?.includes('simulate-seasons')) {
  const n = Number(process.argv[2] ?? 20);
  const seed = Number(process.argv[3] ?? 2026);
  runSeasons(n, seed);
}
