// Estado da carreira do humano: créditos de treino, escolha automática dos treinados,
// registro dos treinos e conclusão da busca do olheiro. Roda dentro do advanceDay.

import type { CareerState, World } from '../types';
import type { MatchResult } from '../match/engine';
import type { TrainingOutcome } from '../player/training';
import { bestTrainee, trainerAccepts } from '../player/training';
import { ovr } from '../player/ratings';
import { runScout } from './scout';

export const START_CREDITS = 10;
/** créditos por vitória, por objetivo cumprido e por título */
export const CREDITS = { win: 1, objective: 5, title: 5 };

export function ensureCareer(world: World): CareerState {
  if (!world.career) {
    world.career = { credits: START_CREDITS, autoTraining: true, scout: null, trainingLog: [], scoutCount: 0 };
  }
  return world.career;
}

/**
 * Antes do treino do dia: com o auxiliar ligado, ele escolhe todos os treinados;
 * desligado, só preenche professores vazios (jogador vendido, por exemplo).
 */
export function prepareHumanTraining(world: World): void {
  const club = world.humanClubId ? world.clubs[world.humanClubId] : null;
  if (!club) return;
  const career = ensureCareer(world);
  const chosen = new Set<number>();
  if (!career.autoTraining) {
    for (const t of club.trainers) {
      const p = t.playerId !== null ? world.players[t.playerId] : null;
      if (p && p.clubId === club.id && trainerAccepts(t.kind, p.pos)) chosen.add(p.id);
      else t.playerId = null;
    }
  }
  for (const t of club.trainers) {
    if (!career.autoTraining && t.playerId !== null) continue;
    const p = bestTrainee(world, club, t.kind, 1.2, chosen);
    t.playerId = p ? p.id : null;
    if (p) chosen.add(p.id);
  }
}

export function logTraining(world: World, outcomes: TrainingOutcome[]): void {
  const career = ensureCareer(world);
  for (const o of outcomes) {
    const p = world.players[o.playerId];
    career.trainingLog.push({ day: world.day, playerId: o.playerId, kind: o.kind, success: o.success, ovr: p ? ovr(p) : 0 });
  }
  if (career.trainingLog.length > 80) career.trainingLog.splice(0, career.trainingLog.length - 80);
}

/** depois dos jogos do dia: créditos por vitória e olheiro */
export function careerAfterMatches(world: World, results: { fixtureId: string; result: MatchResult }[]): void {
  const human = world.humanClubId;
  if (!human) return;
  const career = ensureCareer(world);
  for (const r of results) {
    const f = world.fixtures[r.fixtureId];
    if (f.home !== human && f.away !== human) continue;
    const mine = f.home === human ? r.result.hg : r.result.ag;
    const theirs = f.home === human ? r.result.ag : r.result.hg;
    const { hp, ap } = r.result;
    const pens = hp !== undefined && ap !== undefined ? (f.home === human ? hp - ap : ap - hp) : 0;
    if (mine > theirs || (mine === theirs && pens > 0)) career.credits += CREDITS.win;
  }
}

/** a busca do olheiro termina quando o dia chega */
export function careerAfterDay(world: World): void {
  const career = world.career;
  if (!career?.scout || career.scout.results) return;
  if (world.day >= career.scout.readyDay) career.scout.results = runScout(world, career.scout.filters);
}

/** fim de temporada: créditos pelo objetivo e pelo título; devolve quantos ganhou */
export function careerSeasonEnd(world: World, position: number, objective: number): number {
  if (!world.humanClubId || position <= 0) return 0;
  const career = ensureCareer(world);
  let gain = 0;
  if (position <= objective) gain += CREDITS.objective;
  if (position === 1) {
    gain += CREDITS.title;
    const club = world.clubs[world.humanClubId];
    const comp = club.leagueId ? world.competitions[club.leagueId] : undefined;
    career.trophies = [...(career.trophies ?? []), { season: world.season, compId: club.leagueId ?? '', name: comp?.name ?? 'Liga' }];
  }
  career.credits += gain;
  return gain;
}
