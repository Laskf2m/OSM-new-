// Finanças dos clubes: receitas (TV, bilheteria, patrocínio, prêmios) e despesas (salários, manutenção).
// Valores em milhões. Receitas e despesas fixas são distribuídas pelos dias de jogo da temporada.

import type { Club, MoneyBook, World } from '../types';

export const ECON = {
  /** receita base (TV + patrocínio) de um clube de reputação 100 na liga de fator 1 */
  baseRevenue: 153,
  gateBase: 0.03,
  /** quanto da receita a IA aceita gastar com salários */
  wageCap: 0.72,
  /** reserva mínima de caixa (fração da receita) que a IA não gasta */
  reserve: 0.12,
  /** prêmio médio por clube no fim da temporada (× fator da liga) */
  prizeAvg: 10,
};

/** fator econômico de cada liga (TV, patrocínio, prêmios) */
export const LEAGUE_MONEY: Record<string, number> = {
  ENG: 1, ESP: 0.85, GER: 0.8, ITA: 0.75, FRA: 0.6, POR: 0.5, BRA: 0.45, CONMEBOL: 0.3,
};

export const LEAGUE_GATE: Record<string, number> = {
  ENG: 1, ESP: 0.8, GER: 0.85, ITA: 0.65, FRA: 0.6, POR: 0.4, BRA: 0.35, CONMEBOL: 0.25,
};

export function emptyBook(): MoneyBook {
  return { tv: 0, gate: 0, sponsor: 0, prize: 0, sales: 0, wages: 0, upkeep: 0, purchases: 0 };
}

export function leagueMoney(c: Club): number {
  return LEAGUE_MONEY[c.leagueId ?? c.group] ?? 0.3;
}

/** TV + patrocínio crescem forte com a reputação (clubes grandes faturam muito mais) */
function baseIncome(c: Club): number {
  return ECON.baseRevenue * leagueMoney(c) * (Math.pow(c.reputation / 100, 5) + 0.04);
}

export function tvPerSeason(_world: World, c: Club): number {
  return baseIncome(c) * (2 / 3);
}

export function sponsorPerSeason(_world: World, c: Club): number {
  return baseIncome(c) / 3;
}

/** ocupação do estádio: reputação e preço do ingresso (−5 barato … +5 caro) */
/** patrocínio fixo do humano: contrato assinado ou patrocínios pontuais (85%) */
export function humanSponsorPerSeason(world: World, c: Club): number {
  const s = world.career?.sponsor;
  if (s && s.untilSeason >= world.season) return s.fixed;
  return sponsorPerSeason(world, c) * 0.85;
}

export function occupancy(c: Club): number {
  const price = c.stadium.ticketPrice ?? 0;
  return Math.max(0.2, Math.min(1, (0.5 + c.reputation / 200) * (1 - price * 0.07)));
}

export function gatePerHomeGame(c: Club): number {
  const leagueF = LEAGUE_GATE[c.leagueId ?? c.group] ?? 0.3;
  const priceF = 1 + (c.stadium.ticketPrice ?? 0) * 0.1; // ajuste de preço (−5..+5), escolhido na tela do estádio
  return (c.stadium.capacity / 1000) * ECON.gateBase * leagueF * occupancy(c) * priceF;
}

export function upkeepPerSeason(c: Club): number {
  return (c.stadium.capacity / 1000) * 0.06 + c.trainingLevel * 1.2 + 0.5;
}

export function wageBill(world: World, c: Club): number {
  let s = 0;
  for (const id of c.squad) s += world.players[id]?.wage ?? 0;
  return s;
}

/** receita esperada na temporada (sem vendas/prêmios), base para orçamento da IA */
export function expectedRevenue(world: World, c: Club): number {
  const homeGames = c.leagueId ? (world.leagues.find((l) => l.id === c.leagueId)!.clubIds.length - 1) : 8;
  return tvPerSeason(world, c) + sponsorPerSeason(world, c) + gatePerHomeGame(c) * homeGames;
}

/** liquidação diária: chamada uma vez por dia de jogo */
export function settleDay(world: World, homeClubsToday: Set<string>): void {
  const n = Math.max(1, world.calendar.length);
  for (const c of Object.values(world.clubs)) {
    const b = c.finance.season;
    const tv = tvPerSeason(world, c) / n;
    const sp = (c.id === world.humanClubId ? humanSponsorPerSeason(world, c) : sponsorPerSeason(world, c)) / n;
    const wages = wageBill(world, c) / n;
    const up = upkeepPerSeason(c) / n;
    b.tv += tv; b.sponsor += sp; b.wages += wages; b.upkeep += up;
    let delta = tv + sp - wages - up;
    if (!c.leagueId) {
      // clube de apoio (sem liga): enquanto não houver continentais, a bilheteria esperada entra em parcelas
      const g = (gatePerHomeGame(c) * 8) / n;
      b.gate += g;
      delta += g;
    } else if (homeClubsToday.has(c.id)) {
      const g = gatePerHomeGame(c);
      b.gate += g;
      delta += g;
    }
    c.cash = round1(c.cash + delta);
  }
}

/** prêmio de fim de temporada pela posição na liga (1º leva ~2x a média, último ~0,4x) */
export function leaguePrize(world: World, leagueId: string, position: number, size: number): number {
  const lg = world.leagues.find((l) => l.id === leagueId);
  if (!lg) return 0;
  const avg = ECON.prizeAvg * (LEAGUE_MONEY[leagueId] ?? 0.3);
  const t = size <= 1 ? 1 : (size - position) / (size - 1); // 1 para o campeão, 0 para o último
  return avg * (0.4 + 1.6 * t);
}

export function round1(v: number): number {
  return Math.round(v * 100) / 100;
}
