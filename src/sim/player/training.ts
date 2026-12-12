// Treino: cada professor treina 1 jogador por ciclo. Mesmas regras para humano e CPU.

import { talentFactor } from '../season/talent';
import type { Rng } from '../rng';
import type { Attr, Club, Player, Pos, Trainer, TrainerKind, World } from '../types';
import { ATTR_OF, SECTOR_OF } from '../team/formations';
import { ovr } from './ratings';
import { playerValue } from './value';

export const TRAINER_KINDS: TrainerKind[] = ['ATA', 'MEI', 'DEF', 'GOL'];

export function newTrainers(): Trainer[] {
  return TRAINER_KINDS.map((kind) => ({ kind, playerId: null, locked: false }));
}

/** professor pode treinar este jogador? */
export function trainerAccepts(kind: TrainerKind, pos: Pos): boolean {
  if (kind === 'UNI') return true;
  const sec = SECTOR_OF[pos];
  if (kind === 'GOL') return sec === 'GOL';
  if (kind === 'DEF') return sec === 'DEF';
  if (kind === 'MEI') return sec === 'MEI';
  return sec === 'ATA';
}

/** limite de evolução por treino numa temporada, pela idade */
export function seasonGainCap(age: number): number {
  // o potencial é alcançado em alguns anos, não numa temporada só
  if (age <= 20) return 4;
  if (age <= 23) return 3;
  if (age <= 27) return 2;
  return 1;
}

/** chance (0..1) de o treino de 1 ciclo dar +1 */
export function trainingChance(p: Player, club: Pick<Club, 'trainingLevel'>, kind: TrainerKind, talent = 1): number {
  // com talento demais no mundo, o limite da temporada encolhe (e cresce um pouco se faltar)
  const cap = seasonGainCap(p.age);
  const effCap = talent < 1 ? Math.round(cap * talent) : talent > 1.2 ? cap + 1 : cap;
  if (p.seasonGain >= effCap) return 0;
  const a = p.age;
  const ageF = a <= 21 ? 1 : a <= 24 ? 0.92 : a <= 27 ? 0.8 : a <= 30 ? 0.6 : a <= 33 ? 0.4 : 0.25;
  const cur = ovr(p);
  const gap = p.potential - cur;
  if (gap <= 0) return 0;
  const gapF = gap >= 6 ? 1 : gap >= 3 ? 0.85 : 0.65;
  const moraleF = 0.85 + 0.3 * (p.morale / 100);
  const facility = 1 + 0.06 * club.trainingLevel;
  let highF = cur >= 88 ? 0.7 : cur >= 84 ? 0.85 : 1;
  highF *= talent;
  const uni = kind === 'UNI' ? 1.15 : 1;
  const v = 0.9 * ageF * gapF * moraleF * facility * highF * uni;
  return Math.max(0.03, Math.min(0.97, v));
}

const SECONDARY: Record<Pos, Attr[]> = {
  GL: ['med'], ZC: ['med', 'ata'], ZD: ['med', 'ata'], ZE: ['med', 'ata'],
  VOL: ['def', 'ata'], MC: ['ata', 'def'], MEI: ['ata', 'def'],
  PD: ['med', 'def'], PE: ['med', 'def'], AT: ['med', 'def'],
};

/** aplica +1 (sucesso) no atributo principal e às vezes num secundário */
export function applyTrainingGain(p: Player, rng: Rng): void {
  const main = ATTR_OF[p.pos];
  p[main] = Math.min(99, p[main] + 1);
  if (rng.chance(0.3)) {
    const sec = rng.pick(SECONDARY[p.pos]);
    p[sec] = Math.min(99, p[sec] + 1);
  }
  p.seasonGain++;
  p.value = playerValue(p);
}

export interface TrainingOutcome {
  clubId: string;
  playerId: number;
  kind: TrainerKind;
  success: boolean;
  chance: number;
}

/** um ciclo de um professor (null se ele não tem um jogador válido) */
export function trainOne(world: World, club: Club, t: Trainer, rng: Rng): TrainingOutcome | null {
  if (t.playerId === null) return null;
  const p = world.players[t.playerId];
  if (!p || p.clubId !== club.id || !trainerAccepts(t.kind, p.pos)) {
    t.playerId = null;
    return null;
  }
  const chance = trainingChance(p, club, t.kind, talentFactor(world, p[ATTR_OF[p.pos]]));
  const success = chance > 0 && rng.chance(chance);
  if (success) applyTrainingGain(p, rng);
  p.fitness = Math.max(40, p.fitness - 2);
  return { clubId: club.id, playerId: p.id, kind: t.kind, success, chance };
}

/** executa um ciclo de treino de um clube */
export function runTrainingCycle(world: World, club: Club, rng: Rng): TrainingOutcome[] {
  const out: TrainingOutcome[] = [];
  for (const t of club.trainers) {
    const o = trainOne(world, club, t, rng);
    if (o) out.push(o);
  }
  return out;
}

/** chance atual de evolução de um jogador com um professor */
export function chanceFor(world: World, club: Club, p: Player, kind: TrainerKind): number {
  return trainingChance(p, club, kind, talentFactor(world, p[ATTR_OF[p.pos]]));
}

/** sugestão de melhor candidato para um professor (usada pela IA e pelo botão "Melhor candidato") */
export function bestTrainee(world: World, club: Club, kind: TrainerKind, youthBias = 1, exclude: Set<number> = new Set()): Player | null {
  let best: Player | null = null;
  let bv = 0;
  for (const id of club.squad) {
    const p = world.players[id];
    if (!p || p.injury || exclude.has(id) || !trainerAccepts(kind, p.pos)) continue;
    const ch = trainingChance(p, club, kind, talentFactor(world, p[ATTR_OF[p.pos]]));
    if (ch <= 0.05) continue;
    const starter = club.lineup.includes(id) ? 1.25 : 1;
    const young = p.age <= 23 ? youthBias : 1;
    const v = ch * starter * young * (1 + (p.potential - ovr(p)) * 0.02);
    if (v > bv) { bv = v; best = p; }
  }
  return best;
}
