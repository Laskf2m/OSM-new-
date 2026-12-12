// Funções da carreira do jogador humano que a interface usa (sem React).

import type { Club, Fixture, World } from '../types';
import { clubLevel } from '../team/level';
import { sortTable } from '../competition/league';
import { ensureCareer, prepareHumanTraining } from './progress';
import { manageListings } from '../ai/ai';
import { subRng } from '../rng';

/** assume o comando de um clube: o manager do clube passa a ser o humano */
export function startCareer(world: World, clubId: string, managerName: string): void {
  const club = world.clubs[clubId];
  if (!club) throw new Error(`clube desconhecido: ${clubId}`);
  if (world.humanClubId && world.humanClubId !== clubId) {
    const old = world.managers[world.clubs[world.humanClubId].managerId];
    if (old) old.human = false;
  }
  world.humanClubId = clubId;
  const mgr = world.managers[club.managerId];
  mgr.human = true;
  mgr.name = managerName.trim() || 'Você';
  mgr.nationality = 'Brasil';
  mgr.personality = 'equilibrado';
  // o auxiliar escolhe quem treina até o humano mudar na tela de treino
  for (const t of club.trainers) t.playerId = null;
  ensureCareer(world);
  prepareHumanTraining(world);
  // mercado já movimentado no 1º dia (a CPU só lista jogadores conforme os dias passam)
  if (world.day === 0 && world.market.listings.length < 100) {
    const rng = subRng(world.seed, 'mercado-inicial');
    for (const c of Object.values(world.clubs)) if (c.id !== clubId) manageListings(world, c, rng);
  }
}

export function humanClub(world: World): Club | null {
  return world.humanClubId ? world.clubs[world.humanClubId] : null;
}

/** jogo do clube no dia de jogo atual (o próximo a ser jogado), se houver */
export function fixtureToday(world: World, clubId: string): Fixture | null {
  const gd = world.calendar[world.day];
  if (!gd) return null;
  for (const id of gd.fixtureIds) {
    const f = world.fixtures[id];
    if (!f.played && (f.home === clubId || f.away === clubId)) return f;
  }
  return null;
}

/** próximo jogo do clube (de hoje em diante) e o índice do dia de jogo */
export function nextFixture(world: World, clubId: string): { fixture: Fixture; dayIndex: number } | null {
  for (let d = world.day; d < world.calendar.length; d++) {
    for (const id of world.calendar[d].fixtureIds) {
      const f = world.fixtures[id];
      if (!f.played && (f.home === clubId || f.away === clubId)) return { fixture: f, dayIndex: d };
    }
  }
  return null;
}

/** últimos jogos do clube (mais recente por último) */
export function lastFixtures(world: World, clubId: string, n: number): Fixture[] {
  const out: Fixture[] = [];
  for (let d = world.day - 1; d >= 0 && out.length < n; d--) {
    for (const id of world.calendar[d].fixtureIds) {
      const f = world.fixtures[id];
      if (f.played && (f.home === clubId || f.away === clubId)) out.push(f);
    }
  }
  return out.reverse();
}

/** 'V' | 'E' | 'D' do ponto de vista do clube */
export function outcomeFor(f: Fixture, clubId: string): 'V' | 'E' | 'D' {
  const my = f.home === clubId ? f.hg! + (f.hp ?? 0) * 0.01 : f.ag! + (f.ap ?? 0) * 0.01;
  const their = f.home === clubId ? f.ag! + (f.ap ?? 0) * 0.01 : f.hg! + (f.hp ?? 0) * 0.01;
  return my > their ? 'V' : my < their ? 'D' : 'E';
}

/** posição atual do clube na liga (1 = líder) */
export function leaguePosition(world: World, clubId: string): number {
  const club = world.clubs[clubId];
  if (!club.leagueId) return 0;
  const comp = world.competitions[club.leagueId];
  if (!comp) return 0;
  const started = comp.fixtureIds.some((id) => world.fixtures[id]?.played);
  if (!started) return 0;
  return sortTable(comp, world.fixtures).findIndex((r) => r.club === clubId) + 1;
}

/** objetivo da diretoria: posição esperada pela força do elenco na liga */
export function boardObjective(world: World, clubId: string): number {
  const club = world.clubs[clubId];
  const lg = world.leagues.find((l) => l.id === club.leagueId);
  if (!lg) return 0;
  const ranked = lg.clubIds
    .map((id) => ({ id, lv: clubLevel(world, world.clubs[id]) + world.clubs[id].reputation * 0.05 }))
    .sort((a, b) => b.lv - a.lv);
  return ranked.findIndex((x) => x.id === clubId) + 1;
}

/** competição da liga do clube nesta temporada */
export function leagueCompOf(world: World, clubId: string) {
  const club = world.clubs[clubId];
  return club.leagueId ? world.competitions[club.leagueId] ?? null : null;
}

/** número da partida do clube na temporada (1, 2, ...) */
export function matchNumber(world: World, clubId: string): number {
  let n = 1;
  for (let d = 0; d < world.day; d++) {
    for (const id of world.calendar[d].fixtureIds) {
      const f = world.fixtures[id];
      if (f.home === clubId || f.away === clubId) n++;
    }
  }
  return n;
}
