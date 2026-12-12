// Ações do humano no mercado: comprar, propor, responder contrapropostas, vender e
// responder às propostas da CPU. Mercado aberto o ano todo.

import { sellSlots } from './club';
import type { Club, Offer, Player, World } from '../types';
import { ovr } from '../player/ratings';
import { roundMoney } from '../player/value';
import { SECTOR_OF } from '../team/formations';
import { clubLevel } from '../team/level';
import {
  askingPrice, createOffer, evaluateOffer, executeTransfer, listingOf, listPlayer,
  MAX_SQUAD, TRANSFER_TAX, unlistPlayer,
} from '../market/market';
import { answerOffer, transferBudget } from '../ai/ai';

/** mínimo de jogadores que o humano precisa manter */
export const HUMAN_MIN_SQUAD = 18;
const SECTOR_MIN: Record<string, number> = { GOL: 2, DEF: 5, MEI: 4, ATA: 3 };

function human(world: World): Club {
  if (!world.humanClubId) throw new Error('sem clube humano');
  return world.clubs[world.humanClubId];
}

function today(world: World): string {
  return world.calendar[Math.min(world.day, world.calendar.length - 1)]?.date ?? '';
}

const fmt = (v: number) => `${v.toFixed(1).replace('.', ',')}M`;

/** custo total para o comprador (taxa + 10% de comissões) */
export function totalCost(fee: number): number {
  return roundMoney(fee * (1 + TRANSFER_TAX));
}

/** o jogador recusa ir para o clube do humano? (craque não vai para clube bem menor) */
export function playerRefuses(world: World, p: Player): boolean {
  const club = human(world);
  const seller = p.clubId ? world.clubs[p.clubId] : null;
  if (!seller) return false;
  return ovr(p) > clubLevel(world, club) + 7 && club.reputation < seller.reputation - 6;
}

/** motivo que impede a compra (null = pode comprar) */
export function buyBlock(world: World, p: Player, fee: number): string | null {
  const club = human(world);
  if (p.clubId === club.id) return 'Ele já é do seu clube';
  if (!p.clubId) return 'Jogador sem clube';
  if (club.squad.length >= MAX_SQUAD) return `Elenco cheio (${MAX_SQUAD} jogadores). Venda alguém antes.`;
  if (club.cash < totalCost(fee)) return `Dinheiro insuficiente: com as comissões custa ${fmt(totalCost(fee))}`;
  if (playerRefuses(world, p)) return `${p.name} não quer jogar no ${club.name} (clube pequeno demais para ele)`;
  return null;
}

/** preço que o dono pede (o da lista, ou o que ele pediria numa proposta) */
export function priceOf(world: World, p: Player): { price: number; listed: boolean } {
  const l = listingOf(world, p.id);
  if (l) return { price: l.price, listed: true };
  const seller = p.clubId ? world.clubs[p.clubId] : null;
  return { price: seller ? askingPrice(world, seller, p) : p.value, listed: false };
}

/** compra imediata pelo preço da lista */
export function buyNow(world: World, p: Player): string | null {
  const l = listingOf(world, p.id);
  if (!l) return 'Ele não está na lista de transferências: faça uma proposta';
  const block = buyBlock(world, p, l.price);
  if (block) return block;
  executeTransfer(world, p, human(world), l.price, { date: today(world) });
  return null;
}

export function myPendingOffer(world: World, playerId: number): Offer | undefined {
  const id = world.humanClubId;
  return world.market.offers.find((o) => o.from === id && o.playerId === playerId && (o.status === 'pendente' || o.status === 'contraproposta'));
}

/**
 * Proposta por um jogador da CPU. A resposta sai quando o dia avançar
 * (ou na hora, no modo sem esperas). Devolve a proposta ou o motivo do bloqueio.
 */
export function makeOffer(world: World, p: Player, amount: number): Offer | string {
  amount = roundMoney(amount);
  if (amount <= 0) return 'Valor inválido';
  const block = buyBlock(world, p, amount);
  if (block) return block;
  const old = myPendingOffer(world, p.id);
  if (old) old.status = 'cancelada';
  const o = createOffer(world, p, human(world), amount, 0);
  if (world.settings.noWait) answerOffer(world, o);
  return o;
}

/** aceita a contraproposta do vendedor */
export function acceptCounter(world: World, o: Offer): string | null {
  if (o.status !== 'contraproposta' || o.counter === undefined) return 'Não há contraproposta';
  const p = world.players[o.playerId];
  if (!p || p.clubId !== o.to) { o.status = 'cancelada'; return 'O jogador já não está nesse clube'; }
  const block = buyBlock(world, p, o.counter);
  if (block) return block;
  const ans = evaluateOffer(world, world.clubs[o.to], p, o.counter);
  if (ans.kind !== 'aceita') { o.status = 'recusada'; return `${world.clubs[o.to].name} desistiu da negociação`; }
  o.amount = o.counter;
  o.status = 'aceita';
  executeTransfer(world, p, human(world), o.counter, { date: today(world) });
  return null;
}

export function cancelOffer(o: Offer): void {
  if (o.status === 'pendente' || o.status === 'contraproposta') o.status = 'cancelada';
}

// ---------- vendas ----------

export function myListings(world: World) {
  return world.market.listings.filter((l) => l.clubId === world.humanClubId);
}

/** motivo que impede vender o jogador (null = pode) */
export function sellBlock(world: World, p: Player): string | null {
  const club = human(world);
  if (p.clubId !== club.id) return 'Não é do seu clube';
  if (club.squad.length <= HUMAN_MIN_SQUAD) return `Seu elenco precisa de pelo menos ${HUMAN_MIN_SQUAD} jogadores`;
  const sec = SECTOR_OF[p.pos];
  const left = club.squad.filter((id) => id !== p.id && SECTOR_OF[world.players[id].pos] === sec).length;
  if (left < SECTOR_MIN[sec]) {
    const name = sec === 'GOL' ? 'goleiros' : sec === 'DEF' ? 'defensores' : sec === 'MEI' ? 'meio-campistas' : 'atacantes';
    return `Você ficaria com poucos ${name} (mínimo ${SECTOR_MIN[sec]})`;
  }
  return null;
}

export function listForSale(world: World, p: Player, price: number): string | null {
  const slots = sellSlots(world);
  if (!listingOf(world, p.id) && myListings(world).length >= slots) return `Você já tem ${slots} jogadores à venda`;
  const block = sellBlock(world, p);
  if (block) return block;
  if (price <= 0) return 'Preço inválido';
  listPlayer(world, p, price);
  return null;
}

export function removeFromSale(world: World, p: Player): void {
  unlistPlayer(world, p.id);
}

export function incomingOffers(world: World): Offer[] {
  return world.market.offers.filter((o) => o.to === world.humanClubId && o.status === 'pendente');
}

/** aceita uma proposta da CPU por um jogador meu */
export function acceptIncoming(world: World, o: Offer): string | null {
  const p = world.players[o.playerId];
  const buyer = world.clubs[o.from];
  if (o.status !== 'pendente') return 'Esta proposta não está mais valendo';
  if (!p || p.clubId !== world.humanClubId || !buyer) { o.status = 'cancelada'; return 'Proposta cancelada'; }
  const block = sellBlock(world, p);
  if (block) return block;
  if (buyer.squad.length >= MAX_SQUAD) { o.status = 'cancelada'; return `${buyer.name} não tem mais vaga no elenco`; }
  o.status = 'aceita';
  executeTransfer(world, p, buyer, o.amount, { date: today(world) });
  return null;
}

export function rejectIncoming(o: Offer): void {
  if (o.status === 'pendente') o.status = 'recusada';
}

/**
 * Contraproposta do humano a uma proposta da CPU: a CPU responde na hora.
 * Aceita até ~10–25% acima da proposta dela (menos se o manager for duro) e se couber no orçamento.
 */
export function counterIncoming(world: World, o: Offer, amount: number): { accepted: boolean; message: string } {
  amount = roundMoney(amount);
  const p = world.players[o.playerId];
  const buyer = world.clubs[o.from];
  if (o.status !== 'pendente' || !p || !buyer) return { accepted: false, message: 'Esta proposta não está mais valendo' };
  const block = sellBlock(world, p);
  if (block) return { accepted: false, message: block };
  if (amount <= o.amount) {
    const err = acceptIncoming(world, o);
    return { accepted: !err, message: err ?? `${p.name} vendido para o ${buyer.name} por ${fmt(o.amount)}` };
  }
  const tough = world.managers[buyer.managerId]?.toughness ?? 0.5;
  const max = o.amount * (1.1 + (1 - tough) * 0.15);
  const budget = transferBudget(world, buyer).cash / (1 + TRANSFER_TAX);
  if (amount <= max && amount <= Math.max(budget, o.amount)) {
    o.amount = amount;
    o.status = 'aceita';
    executeTransfer(world, p, buyer, amount, { date: today(world) });
    return { accepted: true, message: `${buyer.name} aceitou! ${p.name} vendido por ${fmt(amount)}` };
  }
  o.status = 'recusada';
  return { accepted: false, message: `${buyer.name} achou caro demais e desistiu` };
}
