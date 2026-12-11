import type { Player, Pos } from '../types';
import { ATTR_OF, familiarity } from '../team/formations';

/** overall do jogador na posição principal (o número grande da carta) */
export function ovr(p: Pick<Player, 'pos' | 'ata' | 'def' | 'med'>): number {
  return p[ATTR_OF[p.pos]];
}

/** valor bruto do jogador num slot (atributo do slot × adaptação) */
export function slotRating(p: Pick<Player, 'pos' | 'ata' | 'def' | 'med'>, slot: Pos): number {
  return p[ATTR_OF[slot]] * familiarity(p.pos, slot);
}

/** fator de condição física sobre o rendimento (CF 100 → 1.0; CF 50 → ~0.9) */
export function fitnessFactor(fitness: number): number {
  return 0.8 + 0.2 * Math.min(1, Math.max(0, fitness) / 100);
}

/** fator de moral (0 → 0.95, 50 → 1.0, 100 → 1.04) */
export function moraleFactor(morale: number): number {
  return morale >= 50 ? 1 + ((morale - 50) / 50) * 0.04 : 1 - ((50 - morale) / 50) * 0.05;
}

/** fator de forma pelas últimas notas (média 6.5 = neutro) */
export function formFactor(form: number[]): number {
  if (form.length === 0) return 1;
  const avg = form.reduce((a, b) => a + b, 0) / form.length;
  return 1 + Math.max(-0.03, Math.min(0.03, (avg - 6.5) * 0.02));
}

/** rendimento efetivo num slot, considerando CF, moral e forma */
export function effectiveRating(p: Player, slot: Pos): number {
  return slotRating(p, slot) * fitnessFactor(p.fitness) * moraleFactor(p.morale) * formFactor(p.form);
}

export function isAvailable(p: Player): boolean {
  return !p.injury && p.suspension <= 0;
}

/** curva piecewise-linear [[x,y],...] */
export function applyCurve(points: [number, number][], x: number): number {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (x <= x1) {
      const [x0, y0] = points[i - 1];
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return points[points.length - 1][1];
}
