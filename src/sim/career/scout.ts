// Olheiro: busca jogadores pelo mundo com filtros; termina depois de N dias de jogo
// (configurável), na hora com 1 crédito ou no "modo sem esperas".

import type { Player, ScoutFilters, World } from '../types';
import { subRng, hashString } from '../rng';
import { ovr } from '../player/ratings';
import { SECTOR_OF } from '../team/formations';
import { ensureCareer } from './progress';

export const SCOUT_RESULTS = 15;
export const SCOUT_RUSH_COST = 1;

export function defaultScoutFilters(): ScoutFilters {
  return { sector: 'ALL', pos: null, minOvr: 70, maxOvr: 99, maxAge: 40, nationality: null, leagueId: null };
}

export function matchesFilters(world: World, p: Player, f: ScoutFilters): boolean {
  if (!p.clubId || p.clubId === world.humanClubId) return false;
  if (f.sector !== 'ALL' && SECTOR_OF[p.pos] !== f.sector) return false;
  if (f.pos && p.pos !== f.pos) return false;
  const o = ovr(p);
  if (o < f.minOvr || o > f.maxOvr) return false;
  if (p.age > f.maxAge) return false;
  if (f.nationality && p.nationality !== f.nationality) return false;
  if (f.leagueId && world.clubs[p.clubId]?.leagueId !== f.leagueId) return false;
  return true;
}

/** lista do olheiro: mistura bons jogadores e jovens promessas, com um pouco de acaso */
export function runScout(world: World, f: ScoutFilters): number[] {
  const career = ensureCareer(world);
  const rng = subRng(world.seed, `olheiro-${world.season}-${career.scoutCount}`);
  const scored: { id: number; v: number }[] = [];
  for (const p of Object.values(world.players)) {
    if (!matchesFilters(world, p, f)) continue;
    const o = ovr(p);
    const upside = p.age <= 23 ? Math.max(0, p.potential - o) * 0.8 : 0;
    scored.push({ id: p.id, v: (o + upside) * rng.range(0.92, 1.08) });
  }
  scored.sort((a, b) => b.v - a.v);
  return scored.slice(0, SCOUT_RESULTS).map((x) => x.id);
}

/** começa uma busca; `rush` gasta 1 crédito para terminar na hora */
export function startScout(world: World, filters: ScoutFilters, rush = false): string | null {
  const career = ensureCareer(world);
  if (rush && !world.settings.noWait && career.credits < SCOUT_RUSH_COST) return 'Créditos insuficientes';
  career.scoutCount++;
  const instant = world.settings.noWait || rush || world.settings.scoutDays <= 0;
  if (rush && !world.settings.noWait) career.credits -= SCOUT_RUSH_COST;
  career.scout = { filters: { ...filters }, readyDay: instant ? world.day : world.day + world.settings.scoutDays, results: null };
  if (instant) career.scout.results = runScout(world, filters);
  return null;
}

/** termina a busca em andamento gastando 1 crédito */
export function rushScout(world: World): string | null {
  const career = ensureCareer(world);
  const s = career.scout;
  if (!s || s.results) return null;
  if (career.credits < SCOUT_RUSH_COST) return 'Créditos insuficientes';
  career.credits -= SCOUT_RUSH_COST;
  s.readyDay = world.day;
  s.results = runScout(world, s.filters);
  return null;
}

/** estimativa do olheiro para o potencial (faixa de 4 pontos que contém o valor real) */
export function potentialRange(p: Player, potMax = 99): [number, number] {
  const o = ovr(p);
  const shift = hashString(String(p.id)) % 4; // 0..3: onde o valor real cai dentro da faixa
  const top = Math.max(potMax, p.potential);
  const lo = Math.min(top, Math.max(o, p.potential - shift));
  return [lo, Math.max(lo, Math.min(top, p.potential - shift + 4))];
}
