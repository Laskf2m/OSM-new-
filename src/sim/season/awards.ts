// Prêmios individuais da temporada: Bola de Ouro, Chuteira de Ouro, Revelação e Time do Ano.

import type { AwardEntry, Player, Pos, SeasonAwards, World } from '../types';
import { sortTable } from '../competition/league';
import { ovr } from '../player/ratings';

const MIN_APPS = 15;

function entry(p: Player, value: number): AwardEntry {
  return { playerId: p.id, name: p.name, clubId: p.clubId, pos: p.pos, value: Math.round(value * 100) / 100 };
}

const avg = (p: Player) => (p.stats.apps ? p.stats.ratingSum / p.stats.apps : 0);

/** títulos do clube na temporada (liga vale mais, Champions mais ainda) */
function trophyBonus(world: World): Map<string, number> {
  const bonus = new Map<string, number>();
  const add = (club: string | undefined, v: number) => { if (club) bonus.set(club, (bonus.get(club) ?? 0) + v); };
  for (const comp of Object.values(world.competitions)) {
    if (comp.kind === 'league') add(sortTable(comp, world.fixtures)[0]?.club, 3);
    else if (comp.champion) add(comp.champion, comp.format === 'ucl' ? 5 : comp.format === 'mundial' || comp.format === 'lib' ? 3 : 1);
  }
  return bonus;
}

export function computeAwards(world: World): SeasonAwards {
  const players = Object.values(world.players).filter((p) => p.clubId && p.stats.apps > 0);
  const bonus = trophyBonus(world);
  const score = (p: Player) =>
    (avg(p) - 6) * 12 + p.stats.goals * 0.45 + p.stats.assists * 0.3 + p.stats.motm * 0.5 + (ovr(p) - 75) * 0.4
    + (bonus.get(p.clubId!) ?? 0) + (p.pos === 'GL' ? p.stats.cleanSheets * 0.2 : 0);
  const regulars = players.filter((p) => p.stats.apps >= MIN_APPS);
  const ranked = [...regulars].sort((a, b) => score(b) - score(a));
  const ballonDor = ranked.slice(0, 3).map((p) => entry(p, score(p)));
  const scorer = [...players].sort((a, b) => b.stats.goals - a.stats.goals || avg(b) - avg(a))[0];
  const young = ranked.find((p) => p.age <= 21);

  // Time do Ano em 4-3-3: melhor nota média por posição
  const slots: [Pos[], number][] = [[['GL'], 1], [['ZD'], 1], [['ZC'], 2], [['ZE'], 1], [['VOL', 'MC', 'MEI'], 3], [['PD'], 1], [['AT'], 1], [['PE'], 1]];
  const used = new Set<number>();
  const teamOfYear: AwardEntry[] = [];
  for (const [poss, n] of slots) {
    const pick = regulars.filter((p) => poss.includes(p.pos) && !used.has(p.id)).sort((a, b) => avg(b) - avg(a) || ovr(b) - ovr(a)).slice(0, n);
    for (const p of pick) { used.add(p.id); teamOfYear.push(entry(p, avg(p))); }
  }
  return {
    ballonDor,
    goldenBoot: scorer ? entry(scorer, scorer.stats.goals) : null,
    revelation: young ? entry(young, score(young)) : null,
    teamOfYear,
  };
}
