// Controle da distribuição de talento do mundo.
// Compara o nº de jogadores 80+ e 85+ com o do início da carreira e ajusta, na hora, a facilidade de evoluir
// de quem já está perto do topo. Age rápido (atualizado toda semana), então não oscila como um controle
// pelo potencial dos regens, que só faria efeito anos depois.

import type { World } from '../types';
import { ovr } from '../player/ratings';

/** tolerância acima do início antes de frear */
const SLACK80 = 1.1;
const SLACK85 = 1.3;

export function updateTalentPressure(world: World): void {
  let o80 = 0, o85 = 0;
  for (const id in world.players) {
    const o = ovr(world.players[id]);
    if (o >= 80) { o80++; if (o >= 85) o85++; }
  }
  const t = world.talentTarget;
  world.talentPressure = {
    p80: t.over80 ? o80 / (t.over80 * SLACK80) : 1,
    p85: t.over85 ? o85 / (t.over85 * SLACK85) : 1,
  };
}

/** multiplica a chance de evoluir de um jogador com este overall (1 = neutro) */
export function talentFactor(world: Pick<World, 'talentPressure'>, cur: number): number {
  const tp = world.talentPressure;
  if (!tp || cur < 76) return 1;
  let f = Math.max(0.35, Math.min(1.5, 1 / (tp.p80 * tp.p80)));
  if (cur >= 83) f *= Math.max(0.35, Math.min(1.3, 1 / tp.p85));
  return f;
}
