// Marco 4: a partida ao vivo (passo a passo) dá exatamente o mesmo resultado que a instantânea.
import { describe, expect, it } from 'vitest';
import { loadRawData } from '../scripts/node-data';
import { createWorld } from '../src/sim/data/build';
import { advanceDay, createFixtureSim } from '../src/sim/world';
import { startCareer, fixtureToday, leaguePosition } from '../src/sim/career/career';
import type { World } from '../src/sim/types';

const raw = loadRawData();

function toMyMatch(w: World, club: string) {
  while (!fixtureToday(w, club)) advanceDay(w);
}

describe('partida ao vivo', () => {
  it('ao vivo e instantânea terminam no mesmo mundo', () => {
    const a = createWorld(raw, { seed: 7 });
    const b = createWorld(raw, { seed: 7 });
    const club = Object.values(a.clubs).find((c) => c.leagueId === 'ENG')!.id;
    startCareer(a, club, 'Teste');
    startCareer(b, club, 'Teste');
    expect(leaguePosition(a, club)).toBe(0); // antes do 1º jogo não há posição
    toMyMatch(a, club);
    toMyMatch(b, club);

    advanceDay(a);

    const f = fixtureToday(b, club)!;
    const sim = createFixtureSim(b, f);
    let steps = 0;
    while (sim.step()) steps++;
    expect(steps).toBeGreaterThan(80);
    advanceDay(b, { played: { [f.id]: sim.result() } });

    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(leaguePosition(a, club)).toBeGreaterThan(0);
  });
});
