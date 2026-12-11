// Mercado de transferências: listas, propostas, avaliação do vendedor e execução.
// O mercado fica aberto o ano todo (sem janelas).

import type { Club, Listing, Offer, Player, Pos, World } from '../types';
import { ovr } from '../player/ratings';
import { playerValue, playerWage, roundMoney } from '../player/value';
import { bestLineup } from '../team/lineup';
import { SECTOR_OF } from '../team/formations';
import { round1 } from '../economy/finance';

export const MAX_SQUAD = 30;
export const MIN_SQUAD = 20;
export const TRANSFER_TAX = 0.1;
/** quantos jogadores o humano pode ter na lista ao mesmo tempo (aumenta com o nível do manager) */
export const HUMAN_SELL_SLOTS = 4;

export function listingOf(world: World, playerId: number): Listing | undefined {
  return world.market.listings.find((l) => l.playerId === playerId);
}

export function listPlayer(world: World, p: Player, price: number): Listing | null {
  if (!p.clubId) return null;
  const existing = listingOf(world, p.id);
  const sale = price < p.value * 0.9;
  if (existing) {
    existing.price = roundMoney(price);
    existing.sale = sale;
    return existing;
  }
  const l: Listing = { playerId: p.id, clubId: p.clubId, price: roundMoney(price), day: world.day, sale };
  world.market.listings.push(l);
  return l;
}

export function unlistPlayer(world: World, playerId: number): void {
  world.market.listings = world.market.listings.filter((l) => l.playerId !== playerId);
}

/** importância do jogador no elenco atual: 'craque' (top 3), 'titular', 'reserva', 'sobra' */
export function importance(world: World, club: Club, p: Player): 'craque' | 'titular' | 'reserva' | 'sobra' {
  const ranked = club.squad.map((id) => world.players[id]).sort((a, b) => ovr(b) - ovr(a));
  const idx = ranked.findIndex((x) => x.id === p.id);
  if (idx >= 0 && idx < 3) return 'craque';
  if (club.lineup.includes(p.id)) return 'titular';
  const samePos = ranked.filter((x) => SECTOR_OF[x.pos] === SECTOR_OF[p.pos]);
  const rankInSector = samePos.findIndex((x) => x.id === p.id);
  const needed = SECTOR_OF[p.pos] === 'GOL' ? 2 : SECTOR_OF[p.pos] === 'DEF' ? 7 : SECTOR_OF[p.pos] === 'MEI' ? 6 : 5;
  return rankInSector >= needed || p.age >= 33 ? 'sobra' : 'reserva';
}

/** o vendedor ainda fica com elenco mínimo no setor? */
function canAffordToLose(world: World, club: Club, p: Player): boolean {
  if (club.squad.length <= MIN_SQUAD) return false;
  const sec = SECTOR_OF[p.pos];
  const left = club.squad.filter((id) => id !== p.id && SECTOR_OF[world.players[id].pos] === sec).length;
  const min = sec === 'GOL' ? 2 : sec === 'DEF' ? 5 : sec === 'MEI' ? 4 : 3;
  return left >= min;
}

/** quanto o vendedor (CPU) exige pelo jogador */
export function askingPrice(world: World, seller: Club, p: Player): number {
  const mgr = world.managers[seller.managerId];
  const imp = importance(world, seller, p);
  const mult = imp === 'craque' ? 2.0 : imp === 'titular' ? 1.5 : imp === 'reserva' ? 1.1 : 0.9;
  const tough = 0.85 + (mgr?.toughness ?? 0.5) * 0.35;
  const needCash = seller.cash < 0 ? 0.8 : 1;
  return roundMoney(p.value * mult * tough * needCash);
}

export type SaleAnswer = { kind: 'aceita' } | { kind: 'recusada' } | { kind: 'contraproposta'; amount: number };

/** resposta da CPU a uma proposta pelo jogador */
export function evaluateOffer(world: World, seller: Club, p: Player, amount: number): SaleAnswer {
  if (!canAffordToLose(world, seller, p)) return { kind: 'recusada' };
  const listing = listingOf(world, p.id);
  const required = listing ? listing.price : askingPrice(world, seller, p);
  if (amount >= required) return { kind: 'aceita' };
  if (amount >= required * 0.8) return { kind: 'contraproposta', amount: roundMoney(required) };
  return { kind: 'recusada' };
}

export interface TransferOpts {
  date: string;
  /** devolve true se o comprador conseguir pagar */
  free?: boolean;
}

/** move o jogador e o dinheiro entre os clubes */
export function executeTransfer(world: World, p: Player, buyer: Club, fee: number, opts: TransferOpts): void {
  const seller = p.clubId ? world.clubs[p.clubId] : null;
  unlistPlayer(world, p.id);
  // cancela propostas pendentes por este jogador
  for (const o of world.market.offers) if (o.playerId === p.id && o.status === 'pendente') o.status = 'cancelada';
  if (seller) {
    seller.squad = seller.squad.filter((id) => id !== p.id);
    seller.lineup = seller.lineup.filter((id) => id !== p.id);
    seller.bench = seller.bench.filter((id) => id !== p.id);
    for (const t of seller.trainers) if (t.playerId === p.id) t.playerId = null;
    seller.cash = round1(seller.cash + fee);
    seller.finance.season.sales += fee;
    refreshLineup(world, seller);
  }
  buyer.squad.push(p.id);
  // comprador paga a taxa + 10% de comissões/impostos (some do mundo: freia inflação de caixa)
  const cost = fee * (1 + TRANSFER_TAX);
  buyer.cash = round1(buyer.cash - cost);
  buyer.finance.season.purchases += cost;
  p.clubId = buyer.id;
  p.yellowAcc = {};
  p.morale = Math.min(100, p.morale + 8);
  p.value = playerValue(p);
  p.wage = playerWage(p.value);
  p.contractUntil = world.season + 3;
  giveShirt(world, buyer, p);
  if (buyer.id !== world.humanClubId) refreshLineup(world, buyer);
  const season = world.season;
  world.market.history.push({
    season, date: opts.date, playerId: p.id, name: p.name, from: seller?.id ?? null, to: buyer.id,
    fee: roundMoney(fee), ovr: ovr(p), age: p.age,
  });
  if (world.market.history.length > 600) world.market.history.splice(0, world.market.history.length - 600);
  world.market.countBySeason[season] = (world.market.countBySeason[season] ?? 0) + 1;
  if (fee >= 25 || ovr(p) >= 84 || buyer.id === world.humanClubId || seller?.id === world.humanClubId) {
    world.news.push({
      day: world.day, kind: 'transferencia', clubIds: [buyer.id, ...(seller ? [seller.id] : [])],
      text: `${p.name} (${ovr(p)}) troca ${seller?.name ?? 'sem clube'} por ${buyer.name} por ${fee.toFixed(1).replace('.', ',')}M`,
    });
  }
}

export function refreshLineup(world: World, club: Club): void {
  if (club.id === world.humanClubId) {
    // humano: só remove quem saiu; a UI pede revisão
    club.lineup = club.lineup.filter((id) => club.squad.includes(id));
    return;
  }
  const r = bestLineup(club.squad.map((id) => world.players[id]), club.tactics.formation);
  club.lineup = r.lineup;
  club.bench = r.bench;
}

/** proposta (de qualquer clube) — a resposta sai no dia `answerDay` */
export function createOffer(world: World, p: Player, from: Club, amount: number, delayDays: number): Offer {
  const o: Offer = {
    id: world.market.nextOfferId++, playerId: p.id, from: from.id, to: p.clubId!, amount: roundMoney(amount),
    status: 'pendente', day: world.day, answerDay: world.day + delayDays,
  };
  world.market.offers.push(o);
  return o;
}

/** limpa propostas antigas já resolvidas */
export function pruneOffers(world: World): void {
  world.market.offers = world.market.offers.filter((o) => o.status === 'pendente' || o.status === 'contraproposta' || world.day - o.day < 30);
}

/** dá ao jogador (já no elenco) um número livre, mantendo o atual se ninguém mais o usa */
export function giveShirt(world: World, club: Club, p: Player): void {
  const used = new Set(club.squad.filter((id) => id !== p.id).map((id) => world.players[id]?.shirt));
  if (p.shirt > 0 && !used.has(p.shirt)) return;
  let n = 2;
  while (used.has(n)) n++;
  p.shirt = n;
}

/** jogador gerado "sem clube" contratado de graça para completar elenco */
export function signFreeAgent(world: World, club: Club, pos: Pos, make: (pos: Pos) => Player, date: string): Player {
  const p = make(pos);
  world.players[p.id] = p;
  p.clubId = null;
  executeTransfer(world, p, club, 0, { date, free: true });
  return p;
}
