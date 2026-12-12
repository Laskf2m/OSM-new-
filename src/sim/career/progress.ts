// Estado da carreira do humano: créditos de treino, escolha automática dos treinados,
// registro dos treinos e conclusão da busca do olheiro. Roda dentro do advanceDay.

import type { CareerState, World } from '../types';
import type { MatchResult } from '../match/engine';
import type { TrainingOutcome } from '../player/training';
import { bestTrainee, trainerAccepts } from '../player/training';
import { ovr } from '../player/ratings';
import { runScout } from './scout';
import { addXp, boardAfterMatch, boardSeasonEnd, ensureBoard, fixObjective, sponsorAfterWin, sponsorSeasonEnd, XP } from './club';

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
    const won = mine > theirs || (mine === theirs && pens > 0);
    const lost = mine < theirs || (mine === theirs && pens < 0);
    if (won) { career.credits += CREDITS.win; sponsorAfterWin(world); }
    addXp(world, won ? XP.win : lost ? 0 : XP.draw);
    const league = world.competitions[f.comp]?.kind === 'league';
    if (!ensureBoard(world).fired) boardAfterMatch(world, won ? 'V' : lost ? 'D' : 'E', league);
  }
}

/** a busca do olheiro termina quando o dia chega */
export function careerAfterDay(world: World): void {
  fixObjective(world);
  const career = world.career;
  if (!career?.scout || career.scout.results) return;
  if (world.day >= career.scout.readyDay) career.scout.results = runScout(world, career.scout.filters);
}

export interface CareerSeasonEnd {
  credits: number;
  sponsorBonus: number;
  xp: number;
  fired: boolean;
  confidence: number;
}

/** fim de temporada: créditos, xp, bônus do patrocinador e avaliação da diretoria */
export function careerSeasonEnd(world: World, position: number, objective: number): CareerSeasonEnd {
  const out: CareerSeasonEnd = { credits: 0, sponsorBonus: 0, xp: 0, fired: false, confidence: 0 };
  if (!world.humanClubId || position <= 0) return out;
  const career = ensureCareer(world);
  const met = position <= objective;
  if (met) out.credits += CREDITS.objective;
  if (position === 1) {
    out.credits += CREDITS.title;
    const club = world.clubs[world.humanClubId];
    const comp = club.leagueId ? world.competitions[club.leagueId] : undefined;
    career.trophies = [...(career.trophies ?? []), { season: world.season, compId: club.leagueId ?? '', name: comp?.name ?? 'Liga' }];
  }
  career.credits += out.credits;
  // xp pelos títulos da temporada (liga, copas e continentais)
  const won = (career.trophies ?? []).filter((t) => t.season === world.season);
  const xpTitles = won.reduce((s, t) => {
    const fmt = world.competitions[t.compId]?.format;
    return s + (fmt === 'copa' ? XP.cup : fmt ? XP.continental : XP.title);
  }, 0);
  out.xp = (met ? XP.objective : 0) + xpTitles;
  addXp(world, out.xp);
  out.sponsorBonus = sponsorSeasonEnd(world, met, won.length);
  out.fired = boardSeasonEnd(world, position, objective, won.length);
  out.confidence = ensureBoard(world).confidence;
  return out;
}
