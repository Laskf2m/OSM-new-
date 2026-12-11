// Jogadores novos durante o jogo: revelações da base (regens) e agentes livres.
import type { Rng } from '../rng';
import type { Club, Player, Pos, World } from '../types';
import { makePlayer, randomName } from '../data/generate';
import { countryList, nameGroupOf, namePools } from '../data/registry';
import { clubLevel } from '../team/level';
import { POSITIONS } from '../team/formations';

function nationalityFor(world: World, club: Club, rng: Rng): string {
  if (rng.chance(0.8)) return club.country;
  const others = club.squad.map((id) => world.players[id]?.nationality).filter((n): n is string => !!n && n !== club.country);
  if (others.length && rng.chance(0.7)) return rng.pick(others);
  const all = countryList();
  return all.length ? rng.pick(all) : club.country;
}

/** revelação da base: 16–18 anos, abaixo do nível do clube, com potencial alto */
export function makeYouth(world: World, rng: Rng, club: Club, potShift = 0, pos?: Pos): Player {
  const level = clubLevel(world, club);
  const position = pos ?? POSITIONS[rng.weighted([2, 4, 2, 2, 2, 3, 2, 2, 2, 3])];
  const age = rng.int(16, 18);
  const formador = world.managers[club.managerId]?.personality === 'formador';
  const main = Math.round(Math.max(45, Math.min(level - 4, rng.normal(level - 15, 4))));
  const nat = nationalityFor(world, club, rng);
  const p = makePlayer(rng, { id: world.nextPlayerId++, pos: position, main, age, nationality: nat, clubId: club.id, season: world.season, potMax: world.potMax }, randomName(rng, namePools(), nameGroupOf(nat)));
  const potMean = level - 3 + potShift + (formador ? 2 : 0);
  p.potential = Math.max(main + 3, Math.min(world.potMax, Math.round(rng.normal(potMean, 4.5))));
  return p;
}

/** agente livre para completar elenco (sem custo), um pouco abaixo do nível do clube */
export function makeFreeAgent(world: World, rng: Rng, club: Club, pos: Pos): Player {
  const level = clubLevel(world, club);
  const age = rng.int(22, 31);
  const main = Math.round(Math.max(50, rng.normal(level - 7, 3)));
  const nat = nationalityFor(world, club, rng);
  const p = makePlayer(rng, { id: world.nextPlayerId++, pos, main, age, nationality: nat, clubId: null, season: world.season, potMax: world.potMax }, randomName(rng, namePools(), nameGroupOf(nat)));
  return p;
}
