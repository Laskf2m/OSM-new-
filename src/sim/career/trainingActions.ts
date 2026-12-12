// Ações do humano na tela de treino.

import type { Club, World } from '../types';
import { createRng } from '../rng';
import { chanceFor, trainerAccepts, trainOne, type TrainingOutcome } from '../player/training';
import { leagueMoney, round1 } from '../economy/finance';
import { ensureCareer, logTraining } from './progress';

export const INSTANT_COST = 1;
export const UNIVERSAL_COST = 15;
export const MAX_TRAINING_LEVEL = 5;

function human(world: World): Club {
  if (!world.humanClubId) throw new Error('sem clube humano');
  return world.clubs[world.humanClubId];
}

/** escolha manual de um treinado (desliga o auxiliar, para ele não desfazer a escolha) */
export function setTrainee(world: World, trainerIndex: number, playerId: number | null): string | null {
  const club = human(world);
  const t = club.trainers[trainerIndex];
  if (!t) return 'Professor inexistente';
  if (playerId !== null) {
    const p = world.players[playerId];
    if (!p || p.clubId !== club.id) return 'Jogador não é do seu elenco';
    if (!trainerAccepts(t.kind, p.pos)) return 'Este professor não treina essa posição';
    for (const other of club.trainers) if (other !== t && other.playerId === playerId) other.playerId = null;
  }
  t.playerId = playerId;
  ensureCareer(world).autoTraining = false;
  return null;
}

export function setAutoTraining(world: World, on: boolean): void {
  ensureCareer(world).autoTraining = on;
}

/** termina um ciclo agora, gastando 1 crédito */
export function instantTraining(world: World, trainerIndex: number): TrainingOutcome | string {
  const club = human(world);
  const career = ensureCareer(world);
  const t = club.trainers[trainerIndex];
  if (!t || t.playerId === null) return 'Escolha um jogador para este professor';
  const p = world.players[t.playerId];
  if (!p) return 'Escolha um jogador para este professor';
  if (chanceFor(world, club, p, t.kind) <= 0) return `${p.name} já chegou ao limite de evolução desta temporada`;
  if (career.credits < INSTANT_COST) return 'Créditos insuficientes';
  const rng = createRng(world.rng);
  const out = trainOne(world, club, t, rng);
  world.rng = rng.state();
  if (!out) return 'Escolha um jogador para este professor';
  career.credits -= INSTANT_COST;
  logTraining(world, [out]);
  return out;
}

export function hasUniversal(club: Club): boolean {
  return club.trainers.some((t) => t.kind === 'UNI');
}

export function unlockUniversal(world: World): string | null {
  const club = human(world);
  const career = ensureCareer(world);
  if (hasUniversal(club)) return 'Já desbloqueado';
  if (career.credits < UNIVERSAL_COST) return `Precisa de ${UNIVERSAL_COST} créditos`;
  career.credits -= UNIVERSAL_COST;
  club.trainers.push({ kind: 'UNI', playerId: null, locked: false });
  return null;
}

/** custo (M) do próximo nível do centro de treino (mesma conta da CPU) */
export function trainingCenterCost(club: Club): number {
  return round1(12 * (club.trainingLevel + 1) * leagueMoney(club));
}

export function upgradeTrainingCenter(world: World): string | null {
  const club = human(world);
  if (club.trainingLevel >= MAX_TRAINING_LEVEL) return 'Nível máximo';
  const cost = trainingCenterCost(club);
  if (club.cash < cost) return 'Dinheiro insuficiente';
  club.cash = round1(club.cash - cost);
  club.finance.season.upkeep += cost;
  club.trainingLevel++;
  return null;
}
