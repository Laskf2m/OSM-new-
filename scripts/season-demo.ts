import { loadRawData } from './node-data';
import { createWorld } from '../src/sim/data/build';
import { advanceDay, isSeasonOver } from '../src/sim/world';
import { sortTable } from '../src/sim/competition/league';
import { teamRatings } from '../src/sim/team/lineup';
import { ovr } from '../src/sim/player/ratings';

const t0 = performance.now();
const w = createWorld(loadRawData(), { seed: 42 });
const t1 = performance.now();
console.log(`mundo: ${Object.keys(w.clubs).length} clubes, ${Object.keys(w.players).length} jogadores, ${w.calendar.length} dias, criado em ${(t1 - t0).toFixed(0)} ms`);
const top = Object.values(w.players).sort((a, b) => ovr(b) - ovr(a)).slice(0, 12);
console.log('top:', top.map((p) => `${p.name} ${ovr(p)} (${p.value}M)`).join(', '));
for (const id of ['eng-manchester-city', 'eng-brighton', 'esp-real-madrid', 'bra-flamengo', 'fra-troyes']) {
  const c = w.clubs[id];
  console.log(id, c?.tactics.formation, teamRatings(w.players, c.tactics.formation, c.lineup), 'caixa', c.cash, 'elenco', c.squad.length);
}
let days = 0, games = 0, goals = 0;
const t2 = performance.now();
while (!isSeasonOver(w)) { const r = advanceDay(w); days++; for (const x of r.results) { games++; goals += x.result.hg + x.result.ag; } }
const t3 = performance.now();
console.log(`temporada: ${days} dias, ${games} jogos, ${(goals / games).toFixed(2)} gols/jogo, ${(t3 - t2).toFixed(0)} ms (${((t3 - t2) / days).toFixed(1)} ms/dia)`);
for (const comp of Object.values(w.competitions)) {
  const t = sortTable(comp, w.fixtures);
  const name = (id: string) => w.clubs[id].name;
  const sc = Object.entries(comp.scorers).sort((a, b) => b[1] - a[1])[0];
  console.log(`${comp.name}: 1º ${name(t[0].club)} ${t[0].pts} pts | 2º ${name(t[1].club)} ${t[1].pts} | último ${name(t[t.length - 1].club)} ${t[t.length - 1].pts} | artilheiro ${w.players[+sc[0]].name} ${sc[1]}`);
}
