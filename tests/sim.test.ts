import { describe, expect, it } from 'vitest';
import { loadRawData } from '../scripts/node-data';
import { createRng, hashString } from '../src/sim/rng';
import { createWorld } from '../src/sim/data/build';
import { roundRobin, sortTable, emptyRow, applyToRow } from '../src/sim/competition/league';
import { applyCurve, ovr } from '../src/sim/player/ratings';
import { playerValue } from '../src/sim/player/value';
import { advanceDay, isSeasonOver, prepareSide } from '../src/sim/world';
import { MatchSim } from '../src/sim/match/engine';
import { FORMATIONS, FORMATION_IDS } from '../src/sim/team/formations';
import { parseElencosCsv } from '../src/sim/data/raw';
import type { Competition, Fixture } from '../src/sim/types';

const raw = loadRawData();

describe('rng', () => {
  it('é determinístico e serializável', () => {
    const a = createRng(123);
    const b = createRng(123);
    const xs = Array.from({ length: 50 }, () => a.next());
    expect(Array.from({ length: 50 }, () => b.next())).toEqual(xs);
    const c = createRng(a.state());
    const d = createRng(a.state());
    expect(c.next()).toBe(d.next());
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
  });
  it('int fica no intervalo', () => {
    const r = createRng(9);
    for (let i = 0; i < 1000; i++) {
      const v = r.int(3, 7);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(7);
    }
  });
});

describe('pontos corridos', () => {
  const clubs = Array.from({ length: 20 }, (_, i) => `c${i}`);
  const rounds = roundRobin(clubs, createRng(1));
  it('38 rodadas, cada par se enfrenta 2x com mandos trocados', () => {
    expect(rounds.length).toBe(38);
    const seen = new Map<string, number>();
    for (const r of rounds) {
      expect(r.length).toBe(10);
      const inRound = new Set<string>();
      for (const [h, a] of r) {
        expect(inRound.has(h) || inRound.has(a)).toBe(false);
        inRound.add(h); inRound.add(a);
        seen.set(`${h}>${a}`, (seen.get(`${h}>${a}`) ?? 0) + 1);
      }
    }
    expect(seen.size).toBe(20 * 19);
    for (const v of seen.values()) expect(v).toBe(1);
  });
  it('cada time joga 19 em casa', () => {
    const home = new Map<string, number>();
    for (const r of rounds) for (const [h] of r) home.set(h, (home.get(h) ?? 0) + 1);
    for (const c of clubs) expect(home.get(c)).toBe(19);
  });
  it('desempate por confronto direto', () => {
    const comp: Competition = {
      id: 'X', name: 'X', kind: 'league', season: 1, clubs: ['a', 'b', 'c'], tiebreak: ['pts', 'cd', 'sg'],
      table: ['a', 'b', 'c'].map(emptyRow), fixtureIds: ['1', '2'], scorers: {}, assists: {},
    };
    const fx: Record<string, Fixture> = {
      '1': { id: '1', comp: 'X', round: 1, day: 0, home: 'a', away: 'b', hg: 0, ag: 1, played: true },
      '2': { id: '2', comp: 'X', round: 2, day: 1, home: 'b', away: 'c', hg: 0, ag: 5, played: true },
    };
    // a e b com mesmos pontos; a tem saldo melhor, mas b venceu o confronto direto
    const [ra, rb, rc] = comp.table;
    applyToRow(ra, 0, 1); applyToRow(rb, 1, 0); applyToRow(rb, 0, 5); applyToRow(rc, 5, 0);
    applyToRow(ra, 3, 0); // a ganha de alguém fora da lista
    const sorted = sortTable(comp, fx).map((r) => r.club);
    expect(sorted[0]).toBe('c');
    expect(sorted.indexOf('b')).toBeLessThan(sorted.indexOf('a'));
  });
});

describe('dados', () => {
  it('lê a planilha inteira', () => {
    const rows = parseElencosCsv(raw.elencosCsv);
    expect(rows.length).toBeGreaterThan(2500);
  });
  it('curva de escala: 97 → 92 e topo em 92', () => {
    expect(Math.round(applyCurve(raw.escala.pontos, 97))).toBe(92);
    expect(Math.round(applyCurve(raw.escala.pontos, 96))).toBe(92);
    expect(Math.round(applyCurve(raw.escala.pontos, 70))).toBe(69);
  });
  it('valor cresce com o overall', () => {
    const base = { pos: 'AT' as const, def: 10, med: 40, age: 27, potential: 0 };
    let last = 0;
    for (let o = 60; o <= 92; o++) {
      const v = playerValue({ ...base, ata: o, potential: o });
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });
});

describe('mundo', () => {
  const w = createWorld(raw, { seed: 42 });
  it('cria 7 ligas, 163 clubes (com 3 convidados do Mundial) e elencos completos', () => {
    expect(w.leagues.length).toBe(7);
    expect(Object.keys(w.clubs).length).toBe(163);
    for (const c of Object.values(w.clubs)) {
      expect(c.squad.length).toBeGreaterThanOrEqual(24);
      expect(c.squad.filter((id) => w.players[id].pos === 'GL').length).toBeGreaterThanOrEqual(2);
      expect(c.lineup.length).toBe(11);
      const shirts = c.squad.map((id) => w.players[id].shirt);
      expect(new Set(shirts).size).toBe(shirts.length);
    }
  });
  it('ninguém passa de 92; Mbappé e Yamal estão no topo', () => {
    const all = Object.values(w.players);
    expect(Math.max(...all.map(ovr))).toBe(92);
    const mb = all.find((p) => p.name === 'Mbappé')!;
    const ya = all.find((p) => p.name === 'Yamal')!;
    expect(ovr(mb)).toBe(92);
    expect(ovr(ya)).toBe(92);
    expect(all.filter((p) => ovr(p) >= 90).length).toBeLessThanOrEqual(10);
  });
  it('calendário: nenhum clube joga duas vezes no mesmo dia', () => {
    for (const gd of w.calendar) {
      const seen = new Set<string>();
      for (const fid of gd.fixtureIds) {
        const f = w.fixtures[fid];
        expect(seen.has(f.home) || seen.has(f.away)).toBe(false);
        seen.add(f.home); seen.add(f.away);
      }
    }
    const dates = w.calendar.map((d) => d.date);
    expect([...dates].sort()).toEqual(dates);
    expect(dates[0] >= '2026-08-01').toBe(true);
    expect(dates[dates.length - 1] <= '2027-06-30').toBe(true); // Mundial em junho
  });
  it('formações têm 11 slots e 1 goleiro', () => {
    for (const f of FORMATION_IDS) {
      expect(FORMATIONS[f].length).toBe(11);
      expect(FORMATIONS[f].filter((s) => s.pos === 'GL').length).toBe(1);
    }
  });
});

describe('simulação', () => {
  it('mesma seed ⇒ mesma temporada', () => {
    const a = createWorld(raw, { seed: 7 });
    const b = createWorld(raw, { seed: 7 });
    for (let i = 0; i < 5; i++) { advanceDay(a); advanceDay(b); }
    const score = (w: typeof a) => Object.values(w.fixtures).filter((f) => f.played).map((f) => `${f.id}:${f.hg}-${f.ag}`).sort();
    expect(score(a)).toEqual(score(b));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  it('save → load (JSON) preserva o estado e continua igual', () => {
    const a = createWorld(raw, { seed: 11 });
    advanceDay(a);
    const b = JSON.parse(JSON.stringify(a));
    advanceDay(a); advanceDay(b);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
  it('partida de mata-mata sempre tem vencedor', () => {
    const w = createWorld(raw, { seed: 3 });
    const clubs = Object.values(w.clubs);
    for (let i = 0; i < 60; i++) {
      const h = clubs[i % clubs.length], a = clubs[(i * 7 + 3) % clubs.length];
      if (h === a) continue;
      const r = new MatchSim(prepareSide(w, h, true), prepareSide(w, a, true), createRng(i), { ko: true }).run();
      const hw = r.hg + (r.hp ?? 0), aw = r.ag + (r.ap ?? 0);
      expect(hw).not.toBe(aw);
    }
  });
  it('temporada inteira roda sem erros, rápido, e tabelas fecham', () => {
    const w = createWorld(raw, { seed: 5 });
    const t0 = performance.now();
    let maxDay = 0;
    while (!isSeasonOver(w)) {
      const t = performance.now();
      advanceDay(w);
      maxDay = Math.max(maxDay, performance.now() - t);
    }
    expect(performance.now() - t0).toBeLessThan(15000);
    expect(maxDay).toBeLessThan(1000);
    for (const comp of Object.values(w.competitions)) {
      if (comp.kind !== 'league') continue; // copas e continentais: tests/competicoes.test.ts
      const n = comp.clubs.length;
      for (const row of comp.table) {
        expect(row.p).toBe(2 * (n - 1));
        expect(row.w * 3 + row.d).toBe(row.pts);
      }
      const goals = comp.table.reduce((s, r) => s + r.gf, 0);
      const conceded = comp.table.reduce((s, r) => s + r.ga, 0);
      expect(goals).toBe(conceded);
      const avg = goals / (n * (n - 1));
      expect(avg).toBeGreaterThan(2.0);
      expect(avg).toBeLessThan(3.2);
    }
  }, 30000);
});
