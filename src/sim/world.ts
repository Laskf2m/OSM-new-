// Avanço do tempo: um "dia de jogo" por chamada.

import { updateTalentPressure } from './season/talent';
import { createRng, subRng } from './rng';
import type { Club, Fixture, World } from './types';
import { MatchSim, type MatchResult, type MatchSideInput } from './match/engine';
import { bestLineup } from './team/lineup';
import { isAvailable } from './player/ratings';
import { recordLeagueResult } from './competition/league';
import { daysBetween } from './calendar/season';
import { settleDay } from './economy/finance';
import { runAI, type AiStats } from './ai/ai';
import { runTrainingCycle, type TrainingOutcome } from './player/training';
import { pruneOffers } from './market/market';
import { progressCompetitions } from './competition/cups';
import { recordToTable } from './competition/format';
import { careerAfterDay, careerAfterMatches, logTraining, prepareHumanTraining } from './career/progress';

export interface DayReport {
  day: number;
  date: string;
  results: { fixtureId: string; result: MatchResult }[];
  seasonOver: boolean;
  ai: AiStats;
  /** treinos do clube humano neste dia */
  humanTraining: TrainingOutcome[];
}

export interface AdvanceOptions {
  /** resultado já jogado ao vivo pela UI, por fixtureId */
  played?: Record<string, MatchResult>;
  /** guarda os eventos completos só destes clubes (para a UI) */
  keepEventsFor?: string[];
}

export function isSeasonOver(world: World): boolean {
  return world.day >= world.calendar.length;
}

/** prepara a escalação de um clube para a partida (IA ou humano com correção de indisponíveis) */
export function prepareSide(world: World, club: Club, auto: boolean): MatchSideInput {
  const squad = club.squad.map((id) => world.players[id]);
  const isHuman = club.id === world.humanClubId;
  if (!isHuman || !validLineup(world, club)) {
    const r = bestLineup(squad, club.tactics.formation);
    club.lineup = r.lineup;
    club.bench = r.bench;
  }
  const starters = club.lineup.map((id) => world.players[id]).filter(Boolean);
  const startersSet = new Set(club.lineup);
  const bench = club.bench
    .map((id) => world.players[id])
    .filter((p) => p && !startersSet.has(p.id) && isAvailable(p))
    .slice(0, 9);
  return { clubId: club.id, tactics: club.tactics, starters, bench, auto };
}

function validLineup(world: World, club: Club): boolean {
  if (club.lineup.length !== 11) return false;
  const set = new Set(club.squad);
  return club.lineup.every((id) => set.has(id) && world.players[id] && isAvailable(world.players[id]));
}

/** monta a partida de um jogo do calendário (a mesma para o modo ao vivo e o instantâneo) */
export function createFixtureSim(world: World, f: Fixture): MatchSim {
  const home = world.clubs[f.home];
  const away = world.clubs[f.away];
  const rng = subRng(world.seed, f.id);
  return new MatchSim(prepareSide(world, home, true), prepareSide(world, away, true), rng, {
    ko: f.ko,
    neutral: f.neutral,
    aggregate: firstLegAggregate(world, f),
    referee: refereeOf(world, f),
    injuries: world.settings.injuries,
  });
}

/** jogo de volta: gols do mandante e do visitante de hoje no jogo de ida */
export function firstLegAggregate(world: World, f: Fixture): [number, number] | undefined {
  if (f.leg !== 2 || f.tie === undefined) return undefined;
  const tie = world.competitions[f.comp]?.ties?.[f.tie];
  const first = tie ? world.fixtures[tie.fixtureIds[0]] : undefined;
  if (!first?.played) return undefined;
  // na ida o mandante de hoje jogou fora
  return [first.ag!, first.hg!];
}

/** rigor do árbitro (1–5), fixo por jogo */
export function refereeOf(world: World, f: Fixture): number {
  return 1 + subRng(world.seed ^ 0x5eed, f.id).int(0, 4);
}

export function simulateFixture(world: World, f: Fixture): MatchResult {
  return createFixtureSim(world, f).run();
}

/** aplica o resultado: placar, tabela, estatísticas, condição, lesões, suspensões, moral */
export function applyResult(world: World, f: Fixture, res: MatchResult): void {
  f.hg = res.hg;
  f.ag = res.ag;
  if (res.hp !== undefined) { f.hp = res.hp; f.ap = res.ap; }
  f.played = true;
  const comp = world.competitions[f.comp];
  if (comp?.kind === 'league') {
    recordLeagueResult(comp, f);
    // notas da rodada (Time da Rodada na sala de imprensa)
    if (comp.roundRatings?.round !== f.round) comp.roundRatings = { round: f.round, list: [] };
    for (const l of res.players) if (l.minutes >= 30) comp.roundRatings.list.push([l.id, Math.round(l.rating * 10) / 10]);
  }
  else if (comp && f.group !== undefined && comp.groups?.[f.group]) recordToTable(comp.groups[f.group].table, f);
  else if (comp?.kind === 'swiss' && f.stage === 0) recordToTable(comp.table, f);

  const sideClub = [f.home, f.away];
  const used = new Set<number>();
  for (const l of res.players) {
    const p = world.players[l.id];
    if (!p) continue;
    used.add(p.id);
    const s = p.stats;
    s.apps++;
    if (l.started) s.starts++;
    s.minutes += l.minutes;
    s.goals += l.goals;
    s.assists += l.assists;
    s.ratingSum += l.rating;
    s.yellows += l.yellow;
    if (l.red) s.reds++;
    s.saves += l.saves;
    s.tackles += l.tackles;
    if (res.motm === p.id) s.motm++;
    const conceded = l.side === 0 ? res.ag : res.hg;
    if (conceded === 0 && l.minutes >= 60 && (p.pos === 'GL' || p.pos === 'ZC' || p.pos === 'ZD' || p.pos === 'ZE')) s.cleanSheets++;
    if (comp) {
      if (l.goals) comp.scorers[p.id] = (comp.scorers[p.id] ?? 0) + l.goals;
      if (l.assists) comp.assists[p.id] = (comp.assists[p.id] ?? 0) + l.assists;
    }
    p.fitness = l.fitness;
    p.form.push(l.rating);
    if (p.form.length > 5) p.form.shift();
    // moral pelo resultado
    const my = l.side === 0 ? res.hg : res.ag;
    const their = l.side === 0 ? res.ag : res.hg;
    p.morale = clamp(p.morale + (my > their ? 4 : my < their ? -4 : 0) + (l.rating >= 7.5 ? 2 : l.rating < 5.5 ? -2 : 0), 0, 100);
    // cartões
    if (l.red) {
      p.suspension += l.yellow >= 2 ? 1 : 2;
    } else if (l.yellow) {
      const acc = (p.yellowAcc[f.comp] ?? 0) + l.yellow;
      if (acc >= 5) { p.suspension += 1; p.yellowAcc[f.comp] = 0; } else p.yellowAcc[f.comp] = acc;
    }
  }
  for (const inj of res.injuries) {
    const p = world.players[inj.id];
    if (p && (!p.injury || p.injury.days < inj.days)) p.injury = { days: inj.days, kind: inj.kind };
  }
  // suspensões cumpridas por quem não pôde jogar
  for (const cid of sideClub) {
    const club = world.clubs[cid];
    for (const pid of club.squad) {
      const p = world.players[pid];
      if (!used.has(pid) && p.suspension > 0) p.suspension--;
      if (!used.has(pid) && p.suspension === 0 && !p.injury) {
        // quem não joga perde um pouco de moral (mais se for bom)
        p.morale = clamp(p.morale - 0.5, 20, 100);
      }
    }
  }
}

/** recuperação física e de lesões pela passagem de `days` dias */
export function passDays(world: World, days: number): void {
  if (days <= 0) return;
  for (const p of Object.values(world.players)) {
    if (p.clubId === null) continue;
    p.fitness = Math.min(100, p.fitness + days * 6);
    if (p.injury) {
      p.injury.days -= days;
      if (p.injury.days <= 0) p.injury = null;
    }
    // moral volta lentamente para 60
    p.morale += (60 - p.morale) * Math.min(1, days * 0.01);
  }
}

/** joga o próximo dia de jogo do calendário */
export function advanceDay(world: World, opts: AdvanceOptions = {}): DayReport {
  if (isSeasonOver(world)) return { day: world.day, date: '', results: [], seasonOver: true, ai: { transfers: 0, offersToHuman: 0 }, humanTraining: [] };
  const gd = world.calendar[world.day];
  const results: DayReport['results'] = [];
  for (const fid of gd.fixtureIds) {
    const f = world.fixtures[fid];
    if (f.played) continue;
    const res = opts.played?.[fid] ?? simulateFixture(world, f);
    applyResult(world, f, res);
    const keep = opts.keepEventsFor?.some((c) => c === f.home || c === f.away);
    results.push({ fixtureId: fid, result: keep ? res : { ...res, events: [] } });
  }
  // finanças do dia (bilheteria para quem jogou em casa)
  const homes = new Set(gd.fixtureIds.map((id) => world.fixtures[id].home));
  settleDay(world, homes);
  // treino do humano + IA da CPU (treino, mercado, táticas)
  const rng = createRng(world.rng);
  // copas e continentais: fecha fases completas e sorteia as próximas
  progressCompetitions(world, rng);
  const cycles = world.settings.trainingPerDay;
  const humanTraining: TrainingOutcome[] = [];
  const human = world.humanClubId ? world.clubs[world.humanClubId] : null;
  if (human) {
    careerAfterMatches(world, results);
    prepareHumanTraining(world);
    for (let c = 0; c < cycles; c++) humanTraining.push(...runTrainingCycle(world, human, rng));
    logTraining(world, humanTraining);
  }
  if (world.day % 7 === 0) updateTalentPressure(world);
  const ai = runAI(world, rng, gd.date, cycles);
  pruneOffers(world);
  world.rng = rng.state();
  world.day++;
  // recuperação até o próximo dia de jogo (assim o próximo jogo, ao vivo ou não, parte do mesmo estado)
  const next = world.calendar[world.day];
  if (next) passDays(world, daysBetween(gd.date, next.date));
  if (human) careerAfterDay(world);
  return { day: gd.index, date: gd.date, results, seasonOver: isSeasonOver(world), ai, humanTraining };
}

/** avança até a condição ser verdadeira ou a temporada acabar */
export function advanceUntil(world: World, stop: (w: World) => boolean, maxDays = 1000): DayReport[] {
  const out: DayReport[] = [];
  for (let i = 0; i < maxDays && !isSeasonOver(world); i++) {
    out.push(advanceDay(world));
    if (stop(world)) break;
  }
  return out;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

