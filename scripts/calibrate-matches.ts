// Simula N partidas entre clubes aleatórios e imprime a distribuição de resultados.
// Uso: npm run calibrate:matches -- [N] [seed]
import { loadRawData } from './node-data';
import { createWorld } from '../src/sim/data/build';
import { prepareSide } from '../src/sim/world';
import { MatchSim, PARAMS } from '../src/sim/match/engine';

if (process.env.P) Object.assign(PARAMS, JSON.parse(process.env.P));
import { createRng } from '../src/sim/rng';
import { teamRatings } from '../src/sim/team/lineup';

const N = Number(process.argv[2] ?? 10000);
const seed = Number(process.argv[3] ?? 7);

export function calibrate(n: number, s: number, quiet = false) {
  const world = createWorld(loadRawData(), { seed: s });
  world.settings.injuries = true;
  const rng = createRng(s * 31 + 1);
  // só clubes das ligas (os de apoio têm elencos mais incertos), pares dentro e entre ligas
  const clubs = Object.values(world.clubs).filter((c) => c.leagueId);
  const ovrOf = new Map(clubs.map((c) => [c.id, teamRatings(world.players, c.tactics.formation, c.lineup).overall]));

  let goals = 0, hw = 0, dr = 0, aw = 0, nil = 0, shots = 0, onT = 0, fouls = 0, yellows = 0, reds = 0, corners = 0, pens = 0, inj = 0;
  let possSum = 0;
  const scoreCount = new Map<string, number>();
  const goalsHist = new Array(12).fill(0);
  // diferença de overall (mais forte − mais fraco) → [jogos, vitórias do mais forte, empates]
  const byDiff = new Map<number, [number, number, number]>();
  const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    const h = clubs[rng.int(0, clubs.length - 1)];
    let a = clubs[rng.int(0, clubs.length - 1)];
    while (a === h) a = clubs[rng.int(0, clubs.length - 1)];
    // condição física "fresca" para não acumular cansaço entre jogos de teste
    for (const c of [h, a]) for (const pid of c.squad) { const p = world.players[pid]; p.fitness = 100; p.injury = null; p.suspension = 0; }
    const sim = new MatchSim(prepareSide(world, h, true), prepareSide(world, a, true), createRng(rng.int(1, 2 ** 31)), { referee: rng.int(1, 5) });
    const r = sim.run();
    goals += r.hg + r.ag;
    if (r.hg > r.ag) hw++; else if (r.hg === r.ag) dr++; else aw++;
    if (r.hg + r.ag === 0) nil++;
    goalsHist[Math.min(11, r.hg + r.ag)]++;
    const key = `${r.hg}-${r.ag}`;
    scoreCount.set(key, (scoreCount.get(key) ?? 0) + 1);
    for (const st of r.stats) { shots += st.shots; onT += st.onTarget; fouls += st.fouls; yellows += st.yellows; reds += st.reds; corners += st.corners; }
    possSum += r.stats[0].possession / (r.stats[0].possession + r.stats[1].possession);
    pens += r.events.filter((e) => e.k === 'penalty' || e.k === 'pen-miss').length;
    inj += r.injuries.length;
    const oh = ovrOf.get(h.id)!, oa = ovrOf.get(a.id)!;
    const diff = Math.abs(oh - oa);
    const bucket = Math.min(20, Math.round(diff / 2.5) * 2.5);
    const rec = byDiff.get(bucket) ?? [0, 0, 0];
    rec[0]++;
    const strongHome = oh >= oa;
    const sg = strongHome ? r.hg : r.ag, wg = strongHome ? r.ag : r.hg;
    if (sg > wg) rec[1]++; else if (sg === wg) rec[2]++;
    byDiff.set(bucket, rec);
  }
  const ms = performance.now() - t0;
  const pct = (x: number) => `${((100 * x) / n).toFixed(1)}%`;
  const summary = {
    goals: goals / n, home: hw / n, draw: dr / n, away: aw / n, nil: nil / n,
    byDiff: [...byDiff.entries()].sort((a, b) => a[0] - b[0]).map(([d, [g, w, e]]) => ({ diff: d, games: g, win: w / g, draw: e / g })),
  };
  if (!quiet) {
    console.log(`\n${n} partidas em ${ms.toFixed(0)} ms (${(ms / n).toFixed(3)} ms/partida)`);
    console.log(`Gols por jogo: ${(goals / n).toFixed(2)}   (meta ~2,6)`);
    console.log(`Mandante ${pct(hw)} | Empate ${pct(dr)} | Visitante ${pct(aw)}   (meta ~45 / 27 / 28)`);
    console.log(`0x0: ${pct(nil)}   (meta 7–9%)`);
    console.log(`Por jogo: chutes ${(shots / n).toFixed(1)}, no alvo ${(onT / n).toFixed(1)}, escanteios ${(corners / n).toFixed(1)}, faltas ${(fouls / n).toFixed(1)}, amarelos ${(yellows / n).toFixed(2)}, vermelhos ${(reds / n).toFixed(3)}, pênaltis ${(pens / n).toFixed(2)}, lesões ${(inj / n).toFixed(2)}`);
    console.log(`Posse média do mandante: ${(100 * possSum / n).toFixed(1)}%`);
    console.log('\nGols no jogo:', goalsHist.map((c, i) => `${i}${i === 11 ? '+' : ''}: ${pct(c)}`).join('  '));
    console.log('\nPlacares mais comuns:');
    console.log([...scoreCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, c]) => `${k} ${pct(c)}`).join('  '));
    console.log('\nDiferença de overall → vitória do mais forte / empate / derrota  (meta: +5 ≈ 60%, +10 ≈ 75%, +15 ≈ 85%)');
    for (const r of summary.byDiff) {
      console.log(`  ${String(r.diff).padStart(4)}: ${String(r.games).padStart(5)} jogos | V ${(100 * r.win).toFixed(1)}% | E ${(100 * r.draw).toFixed(1)}% | D ${(100 * (1 - r.win - r.draw)).toFixed(1)}%`);
    }
  }
  return summary;
}

if (process.argv[1]?.includes('calibrate-matches')) calibrate(N, seed);
