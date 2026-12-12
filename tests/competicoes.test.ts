// Marco 6: copas nacionais, Champions (fase de liga), Libertadores, Sul-Americana, Mundial e fim de temporada.
import { describe, expect, it } from 'vitest';
import { loadRawData } from '../scripts/node-data';
import { createWorld } from '../src/sim/data/build';
import { advanceDay, isSeasonOver } from '../src/sim/world';
import { startNextSeason } from '../src/sim/season/endOfSeason';
import { sortTable } from '../src/sim/competition/league';
import { tieAggregate, tieWinner } from '../src/sim/competition/format';
import type { World } from '../src/sim/types';

const raw = loadRawData();
const w: World = createWorld(raw, { seed: 7 });
while (!isSeasonOver(w)) advanceDay(w);

describe('temporada com copas e continentais', () => {
  it('todas as competições terminam com campeão e todos os jogos jogados', () => {
    const ids = Object.keys(w.competitions);
    for (const id of ['COPA-ENG', 'CLIGA-ENG', 'COPA-ESP', 'COPA-ITA', 'COPA-GER', 'COPA-FRA', 'COPA-POR', 'COPA-BRA', 'UCL', 'LIB', 'SULA', 'MUNDIAL']) {
      expect(ids).toContain(id);
      expect(w.competitions[id].champion, id).toBeTruthy();
    }
    for (const f of Object.values(w.fixtures)) expect(f.played, f.id).toBe(true);
  });

  it('nenhum clube joga duas vezes no mesmo dia', () => {
    for (const gd of w.calendar) {
      const seen = new Set<string>();
      for (const id of gd.fixtureIds) {
        const f = w.fixtures[id];
        expect(seen.has(f.home) || seen.has(f.away), `${f.id} em ${gd.date}`).toBe(false);
        seen.add(f.home); seen.add(f.away);
      }
    }
  });

  it('Champions: 36 clubes, 8 jogos cada contra adversários diferentes, 3 a 5 em casa', () => {
    const ucl = w.competitions.UCL;
    expect(ucl.clubs.length).toBe(36);
    const league = ucl.fixtureIds.map((id) => w.fixtures[id]).filter((f) => f.stage === 0);
    expect(league.length).toBe(144);
    let sameCountry = 0;
    for (const c of ucl.clubs) {
      const mine = league.filter((f) => f.home === c || f.away === c);
      expect(mine.length).toBe(8);
      const opp = mine.map((f) => (f.home === c ? f.away : f.home));
      expect(new Set(opp).size).toBe(8);
      const home = mine.filter((f) => f.home === c).length;
      expect(home).toBeGreaterThanOrEqual(3);
      expect(home).toBeLessThanOrEqual(5);
      sameCountry += opp.filter((o) => w.clubs[o].country === w.clubs[c].country).length;
    }
    expect(sameCountry / 2).toBeLessThanOrEqual(6); // quase nunca dois clubes do mesmo país
    expect(sortTable(ucl, w.fixtures).reduce((s, r) => s + r.p, 0)).toBe(288);
  });

  it('mata-mata em 2 jogos: vencedor bate com o agregado (ou pênaltis no jogo de volta)', () => {
    let checked = 0;
    for (const comp of Object.values(w.competitions)) {
      for (const t of comp.ties ?? []) {
        expect(t.winner).toBe(tieWinner(t, w.fixtures));
        if (t.fixtureIds.length !== 2) continue;
        const [a, b] = tieAggregate(t, w.fixtures)!;
        if (a !== b) expect(t.winner).toBe(a > b ? t.a : t.b);
        else expect(w.fixtures[t.fixtureIds[1]].hp).toBeDefined();
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(40);
  });

  it('Libertadores tem 8 grupos de 4 e os terceiros vão para a Sul-Americana', () => {
    const lib = w.competitions.LIB;
    expect(lib.groups!.length).toBe(8);
    for (const g of lib.groups!) expect(g.table.every((r) => r.p === 6)).toBe(true);
    expect(w.competitions.SULA.clubs.length).toBe(16);
  });

  it('Mundial com 8 clubes, incluindo os campeões da Champions e da Libertadores', () => {
    const m = w.competitions.MUNDIAL;
    expect(m.clubs.length).toBe(8);
    expect(m.clubs).toContain(w.competitions.UCL.champion);
    expect(m.clubs).toContain(w.competitions.LIB.champion);
    expect(m.clubs.some((c) => w.clubs[c].group === 'MUNDIAL')).toBe(true);
  });

  it('virada: prêmios individuais, vagas pela tabela e novas competições sorteadas', () => {
    const eng = sortTable(w.competitions.ENG, w.fixtures).map((r) => r.club);
    const bra = sortTable(w.competitions.BRA, w.fixtures).map((r) => r.club);
    const cdb = w.competitions['COPA-BRA'].champion!;
    startNextSeason(w);
    const a = w.archive.at(-1)!;
    expect(a.awards!.ballonDor.length).toBe(3);
    expect(a.awards!.teamOfYear.length).toBe(11);
    expect(a.awards!.goldenBoot!.value).toBeGreaterThan(10);
    expect(a.names!.UCL).toBe('Champions League');
    expect(a.champions.MUNDIAL).toBeTruthy();
    expect(w.competitions.UCL.clubs).toEqual(expect.arrayContaining(eng.slice(0, 7)));
    expect(w.competitions.LIB.clubs).toContain(cdb);
    expect(w.competitions.LIB.clubs).toContain(bra[0]);
    expect(w.competitions.UCL.fixtureIds.length).toBe(144);
    expect(w.competitions.LIB.fixtureIds.length).toBe(96);
    for (const f of Object.values(w.fixtures)) expect(f.played).toBe(false);
  });
});
