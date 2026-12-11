import type { Club, World } from '../types';
import { ovr } from '../player/ratings';

/** nível do clube = média dos 14 melhores overalls (com reputação se o elenco for pequeno) */
export function clubLevel(world: World, club: Club): number {
  const ovrs = club.squad.map((id) => ovr(world.players[id])).sort((a, b) => b - a);
  const top = ovrs.slice(0, 14);
  const repLevel = 52 + club.reputation * 0.3;
  if (top.length === 0) return repLevel;
  const avg = top.reduce((a, b) => a + b, 0) / top.length;
  const w = Math.min(1, top.length / 12);
  return avg * w + repLevel * (1 - w);
}
