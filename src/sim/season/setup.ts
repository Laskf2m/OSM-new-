// Monta competições, jogos e calendário de uma temporada.

import type { Rng } from '../rng';
import type { Competition, Fixture, GameDay, World } from '../types';
import { emptyRow, roundRobin } from '../competition/league';
import { seasonWeekends, spreadRounds } from '../calendar/season';

export function setupSeason(world: World, rng: Rng): void {
  const season = world.season;
  world.competitions = {};
  world.fixtures = {};
  const byDate = new Map<string, string[]>();
  const weekends = seasonWeekends(season);

  for (const lg of world.leagues) {
    const comp: Competition = {
      id: lg.id,
      name: lg.name,
      kind: 'league',
      season,
      clubs: [...lg.clubIds],
      tiebreak: lg.tiebreak,
      table: lg.clubIds.map(emptyRow),
      fixtureIds: [],
      scorers: {},
      assists: {},
    };
    const rounds = roundRobin(lg.clubIds, rng, true);
    const dates = spreadRounds(rounds.length, weekends);
    rounds.forEach((pairs, ri) => {
      for (const [home, away] of pairs) {
        const id = `${lg.id}-${season}-${ri + 1}-${world.clubs[home].short}-${world.clubs[away].short}`;
        const f: Fixture = { id, comp: comp.id, round: ri + 1, day: -1, home, away, played: false };
        world.fixtures[id] = f;
        comp.fixtureIds.push(id);
        if (!byDate.has(dates[ri])) byDate.set(dates[ri], []);
        byDate.get(dates[ri])!.push(id);
      }
    });
    world.competitions[comp.id] = comp;
  }

  const dates = [...byDate.keys()].sort();
  world.calendar = dates.map<GameDay>((date, index) => ({ index, date, fixtureIds: byDate.get(date)! }));
  for (const gd of world.calendar) for (const fid of gd.fixtureIds) world.fixtures[fid].day = gd.index;
  world.day = 0;
}
