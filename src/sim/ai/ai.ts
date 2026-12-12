// IA dos clubes controlados pela CPU. Roda uma vez por dia de jogo.

import type { Rng } from '../rng';
import type { Club, FormationId, Offer, Player, Pos, World } from '../types';
import { FORMATIONS, SECTOR_OF } from '../team/formations';
import { bestFormation } from '../team/lineup';
import { ovr, slotRating } from '../player/ratings';
import { bestTrainee, runTrainingCycle, TRAINER_KINDS } from '../player/training';
import { ECON, expectedRevenue, leagueMoney, round1, wageBill } from '../economy/finance';
import {
  askingPrice, createOffer, evaluateOffer, executeTransfer, importance, listingOf, listPlayer,
  MAX_SQUAD, refreshLineup, unlistPlayer, TRANSFER_TAX,
} from '../market/market';
import { playerWage, roundMoney } from '../player/value';
import { makeFreeAgent } from '../season/youth';
import { clubLevel } from '../team/level';
import { SQUAD_TEMPLATE } from '../data/generate';

const OFFENSIVE: FormationId[] = ['4-3-3', '4-3-3-A', '3-4-3', '4-2-4'];
const DEFENSIVE: FormationId[] = ['5-3-2', '5-4-1', '4-5-1', '4-2-3-1'];

export interface AiStats {
  transfers: number;
  offersToHuman: number;
}

export function isCpu(world: World, club: Club): boolean {
  return club.id !== world.humanClubId;
}

/** revisão de formação/estilo conforme elenco e personalidade */
export function reviewTactics(world: World, club: Club): void {
  const mgr = world.managers[club.managerId];
  const bias: Partial<Record<FormationId, number>> = {};
  if (mgr?.personality === 'ofensivo') for (const f of OFFENSIVE) bias[f] = 0.015;
  if (mgr?.personality === 'defensivo') for (const f of DEFENSIVE) bias[f] = 0.015;
  const r = bestFormation(club.squad.map((id) => world.players[id]), bias);
  club.tactics.formation = r.formation;
  club.lineup = r.lineup;
  club.bench = r.bench;
  club.lastTacticsReview = world.day;
}

/** escolhe os jogadores dos professores e treina */
export function aiTraining(world: World, club: Club, rng: Rng, cycles: number): number {
  const mgr = world.managers[club.managerId];
  const youthBias = mgr?.personality === 'formador' ? 1.5 : 1.1;
  let gains = 0;
  for (let c = 0; c < cycles; c++) {
    const chosen = new Set<number>();
    for (const t of club.trainers) {
      const p = bestTrainee(world, club, t.kind, youthBias, chosen);
      t.playerId = p ? p.id : null;
      if (p) chosen.add(p.id);
    }
    gains += runTrainingCycle(world, club, rng).filter((o) => o.success).length;
  }
  return gains;
}

/** posição mais carente do clube (ou null) e o nível do titular atual nela */
export function findNeed(world: World, club: Club): { pos: Pos; current: number; urgency: number } | null {
  const slots = FORMATIONS[club.tactics.formation];
  const xi = club.lineup.map((id) => world.players[id]);
  if (xi.length < 11 || xi.some((p) => !p)) return null;
  const ratings = slots.map((s, i) => slotRating(xi[i], s.pos));
  const level = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  let best: { pos: Pos; current: number; urgency: number } | null = null;
  slots.forEach((s, i) => {
    const p = xi[i];
    let u = level - ratings[i];
    if (p.age >= 32) u += 2 + (p.age - 32);
    if (p.injury && p.injury.days > 25) u += 5;
    if (!best || u > best.urgency) best = { pos: s.pos, current: ratings[i], urgency: u };
  });
  // falta de peças no setor
  const count: Record<string, number> = {};
  for (const id of club.squad) { const pp = world.players[id]; count[pp.pos] = (count[pp.pos] ?? 0) + 1; }
  for (const pos of Object.keys(SQUAD_TEMPLATE) as Pos[]) {
    const short = SQUAD_TEMPLATE[pos] - 1 - (count[pos] ?? 0);
    if (short > 0) {
      const u = 2.5 + short;
      const b = best as { urgency: number } | null;
      if (!b || u > b.urgency) best = { pos, current: Math.max(50, level - 8), urgency: u };
    }
  }
  return best;
}

interface Candidate { p: Player; price: number; listed: boolean; score: number }

/** índice de jogadores por setor (montado 1x por dia) */
export function indexBySector(world: World): Record<string, Player[]> {
  const idx: Record<string, Player[]> = { GOL: [], DEF: [], MEI: [], ATA: [] };
  for (const p of Object.values(world.players)) if (p.clubId) idx[SECTOR_OF[p.pos]].push(p);
  return idx;
}

const STARTERS: Record<string, number> = { GOL: 1, DEF: 4, MEI: 3, ATA: 3 };

/** quantos do elenco, no mesmo setor, são pelo menos tão bons quanto p */
function betterInSector(world: World, club: Club, p: Player): number {
  const sec = SECTOR_OF[p.pos];
  const o = ovr(p);
  let n = 0;
  for (const id of club.squad) {
    const q = world.players[id];
    if (SECTOR_OF[q.pos] === sec && ovr(q) >= o) n++;
  }
  return n;
}

export function transferBudget(world: World, club: Club): { cash: number; wageRoom: number } {
  const rev = expectedRevenue(world, club);
  const mgr = world.managers[club.managerId];
  const spendFrac = mgr?.personality === 'gastador' ? 0.9 : mgr?.personality === 'formador' ? 0.5 : 0.7;
  const cash = Math.max(0, (club.cash - rev * ECON.reserve) * spendFrac);
  const cap = rev * (ECON.wageCap + (mgr?.personality === 'gastador' ? 0.08 : 0));
  return { cash, wageRoom: cap - wageBill(world, club) };
}

/** a CPU não contrata mais craques (85+) se já tiver MAX_STARS no elenco */
export const STAR_OVR = 85;
export const MAX_STARS = 6;

function tryBuy(world: World, club: Club, rng: Rng, idx: Record<string, Player[]>, date: string, stats: AiStats): void {
  if (club.squad.length >= MAX_SQUAD) return;
  const need = findNeed(world, club);
  if (!need) return;
  const mgr = world.managers[club.managerId];
  const gastador = mgr?.personality === 'gastador';
  if (need.urgency < (gastador ? 1 : 2)) return;
  const budget = transferBudget(world, club);
  budget.cash /= 1.1; // comissões
  if (budget.cash < 0.3 || budget.wageRoom < 0.1) return;
  const level = clubLevel(world, club);
  const minRating = need.current + 2;
  // teto de craques por clube (evita um clube juntar todos os melhores do mundo)
  const stars = club.squad.reduce((n, id) => n + (ovr(world.players[id]) >= STAR_OVR ? 1 : 0), 0);
  const pool = idx[SECTOR_OF[need.pos]];
  const cands: Candidate[] = [];
  const consider = (p: Player) => {
    if (!p.clubId || p.clubId === club.id || p.injury) return;
    const r = slotRating(p, need.pos);
    if (r < minRating || p.age > 33) return;
    if (stars >= MAX_STARS && ovr(p) >= STAR_OVR) return;
    const seller = world.clubs[p.clubId];
    // craques não aceitam ir para clubes muito menores
    if (ovr(p) > level + 7 && club.reputation < seller.reputation - 6) return;
    // bons jogadores não querem ser reserva: recusam se o setor já tem titulares tão bons quanto eles
    if (ovr(p) >= 80 && betterInSector(world, club, p) >= STARTERS[SECTOR_OF[p.pos]]) return;
    const listing = listingOf(world, p.id);
    if (!listing && seller.id === world.humanClubId) return;
    const price = listing ? listing.price : askingPrice(world, seller, p);
    if (price > budget.cash) return;
    if (playerWage(p.value) > budget.wageRoom) return;
    const gain = r - need.current;
    let score = gain / Math.pow(Math.max(0.3, price), 0.55);
    if (mgr?.personality === 'formador' && p.age <= 23) score *= 1.6;
    if (gastador) score *= Math.pow(gain, 0.3);
    if (p.age >= 30) score *= 0.75;
    score *= rng.range(0.8, 1.2);
    cands.push({ p, price, listed: !!listing, score });
  };
  for (const l of world.market.listings) {
    const p = world.players[l.playerId];
    if (p && SECTOR_OF[p.pos] === SECTOR_OF[need.pos]) consider(p);
  }
  const sample = Math.min(pool.length, 160);
  for (let i = 0; i < sample; i++) consider(pool[rng.int(0, pool.length - 1)]);
  if (cands.length === 0) {
    // sem alvo viável: completa elenco com agente livre se faltar gente
    return;
  }
  cands.sort((a, b) => b.score - a.score);
  const target = cands[0];
  const seller = world.clubs[target.p.clubId!];
  if (seller.id === world.humanClubId) {
    // proposta para o humano (ele decide na tela de Negociações)
    const dup = world.market.offers.some((o) => o.playerId === target.p.id && o.from === club.id && o.status === 'pendente');
    if (!dup) {
      createOffer(world, target.p, club, target.price * rng.range(0.85, 1.0), 7);
      stats.offersToHuman++;
    }
    return;
  }
  const amount = target.listed ? target.price : roundMoney(target.price * rng.range(0.85, 1.05));
  const ans = evaluateOffer(world, seller, target.p, amount);
  let fee: number | null = null;
  if (ans.kind === 'aceita') fee = amount;
  else if (ans.kind === 'contraproposta' && ans.amount <= budget.cash) fee = ans.amount;
  if (fee !== null) {
    executeTransfer(world, target.p, club, fee, { date });
    stats.transfers++;
  }
}

export function manageListings(world: World, club: Club, rng: Rng): void {
  // tira da lista o que está parado há muito tempo (ou baixa o preço)
  for (const l of world.market.listings.filter((x) => x.clubId === club.id)) {
    const age = world.day - l.day;
    if (age > 12 && !l.sale) {
      const p = world.players[l.playerId];
      l.price = roundMoney(Math.max(p.value * 0.75, l.price * 0.9));
      l.sale = l.price < p.value * 0.9;
      l.day = world.day;
    } else if (age > 24) unlistPlayer(world, l.playerId);
  }
  const squad = club.squad.map((id) => world.players[id]);
  const listedCount = () => world.market.listings.filter((x) => x.clubId === club.id).length;
  if (listedCount() >= 5) return;
  // excesso de elenco
  if (squad.length > 26) {
    const extra = squad
      .filter((p) => !listingOf(world, p.id) && importance(world, club, p) === 'sobra')
      .sort((a, b) => ovr(a) - ovr(b) + (b.age - a.age) * 0.5);
    for (const p of extra.slice(0, squad.length - 26)) listPlayer(world, p, p.value * rng.range(0.95, 1.2));
  }
  // veteranos fora do time
  for (const p of squad) {
    if (p.age >= 32 && !club.lineup.includes(p.id) && !listingOf(world, p.id) && rng.chance(0.15)) {
      listPlayer(world, p, p.value * rng.range(0.9, 1.1));
    }
  }
  // caixa negativo: vende alguém de valor (não os 3 melhores)
  if (club.cash < 0 && listedCount() < 5) {
    const sellable = squad
      .filter((p) => !listingOf(world, p.id) && importance(world, club, p) !== 'craque')
      .sort((a, b) => b.value - a.value);
    if (sellable[0]) listPlayer(world, sellable[0], sellable[0].value * 0.85);
  }
}

/** clube com caixa sobrando investe em infraestrutura (centro de treino e estádio) */
function investInfrastructure(world: World, club: Club): void {
  const rev = expectedRevenue(world, club);
  const excess = club.cash - rev;
  if (excess <= 0) return;
  const L = leagueMoney(club);
  if (club.trainingLevel < 5) {
    const cost = 12 * (club.trainingLevel + 1) * L;
    if (excess > cost) {
      club.cash = round1(club.cash - cost);
      club.finance.season.upkeep += cost;
      club.trainingLevel++;
      return;
    }
  }
  const maxCap = 40000 + club.reputation * 600;
  if (club.stadium.capacity < maxCap) {
    const seats = Math.min(5000, maxCap - club.stadium.capacity);
    const cost = (seats / 1000) * 3 * L;
    if (excess > cost) {
      club.cash = round1(club.cash - cost);
      club.finance.season.upkeep += cost;
      club.stadium.capacity += seats;
    }
  }
}

/** clube muito endividado: vende alguém de valor para quem tiver caixa */
function forcedSale(world: World, club: Club, rng: Rng, date: string): boolean {
  const rev = expectedRevenue(world, club);
  if (club.cash > -0.2 * rev) return false;
  const sellable = club.squad
    .map((id) => world.players[id])
    .filter((p) => importance(world, club, p) !== 'craque' && !p.injury)
    .sort((a, b) => b.value - a.value);
  for (const p of sellable.slice(0, 3)) {
    const price = roundMoney(p.value * 0.9);
    const buyers = Object.values(world.clubs).filter((b) => b.id !== club.id && b.id !== world.humanClubId && b.squad.length < MAX_SQUAD - 1);
    rng.shuffle(buyers);
    for (const b of buyers) {
      const bud = transferBudget(world, b);
      if (bud.cash / 1.1 < price || bud.wageRoom < p.wage) continue;
      if (clubLevel(world, b) > ovr(p) + 4) continue; // não serviria
      executeTransfer(world, p, b, price, { date });
      return true;
    }
  }
  return false;
}

/** completa elencos pequenos com agentes livres */
export function fillThinSquad(world: World, club: Club, rng: Rng, date: string): void {
  // mínimo por setor (aposentadorias podem deixar um clube sem goleiro, por exemplo)
  const SECTOR_MIN: Record<string, number> = { GOL: 2, DEF: 5, MEI: 4, ATA: 3 };
  let guard = 0;
  while (guard++ < 12) {
    const count: Record<string, number> = {};
    const bySector: Record<string, number> = {};
    for (const id of club.squad) {
      const p = world.players[id];
      count[p.pos] = (count[p.pos] ?? 0) + 1;
      bySector[SECTOR_OF[p.pos]] = (bySector[SECTOR_OF[p.pos]] ?? 0) + 1;
    }
    const lacking = Object.keys(SECTOR_MIN).find((sec) => (bySector[sec] ?? 0) < SECTOR_MIN[sec]);
    if (!lacking && club.squad.length >= 22) break;
    const order = (Object.keys(SQUAD_TEMPLATE) as Pos[]).filter((pos) => !lacking || SECTOR_OF[pos] === lacking);
    const pos = order.sort((a, b) => ((count[a] ?? 0) - SQUAD_TEMPLATE[a]) - ((count[b] ?? 0) - SQUAD_TEMPLATE[b]))[0];
    const p = makeFreeAgent(world, rng, club, pos);
    world.players[p.id] = p;
    executeTransfer(world, p, club, 0, { date, free: true });
  }
}

/** responde propostas pendentes feitas a clubes da CPU (inclusive as do humano) */
export function answerOffers(world: World): void {
  for (const o of world.market.offers) {
    if (o.status !== 'pendente' || o.answerDay > world.day) continue;
    answerOffer(world, o);
  }
}

/** resposta de um clube da CPU a uma proposta (executa a transferência se aceitar) */
export function answerOffer(world: World, o: Offer): void {
  const seller = world.clubs[o.to];
  if (!seller || seller.id === world.humanClubId) {
    // proposta da CPU para o humano sem resposta em 7 dias: expira
    if (world.day - o.day > 7) o.status = 'recusada';
    return;
  }
  const p = world.players[o.playerId];
  if (!p || p.clubId !== seller.id) { o.status = 'cancelada'; return; }
  const buyer = world.clubs[o.from];
  const fromHuman = buyer.id === world.humanClubId;
  const ans = evaluateOffer(world, seller, p, o.amount);
  if (ans.kind === 'aceita') o.status = 'aceita';
  else if (ans.kind === 'recusada') o.status = 'recusada';
  else { o.status = 'contraproposta'; o.counter = ans.amount; }
  if (o.status === 'aceita') {
    const canPay = !fromHuman || (buyer.cash >= o.amount * (1 + TRANSFER_TAX) && buyer.squad.length < MAX_SQUAD);
    if (canPay) executeTransfer(world, p, buyer, o.amount, { date: world.calendar[Math.min(world.day, world.calendar.length - 1)]?.date ?? '' });
    else o.status = 'recusada';
  }
  if (fromHuman) {
    const amount = `${o.amount.toFixed(1).replace('.', ',')}M`;
    const text = o.status === 'aceita'
      ? `${seller.name} aceitou ${amount} por ${p.name}. Ele já é seu jogador!`
      : o.status === 'contraproposta'
        ? `${seller.name} pede ${(o.counter ?? 0).toFixed(1).replace('.', ',')}M por ${p.name} (você ofereceu ${amount}).`
        : `${seller.name} recusou ${amount} por ${p.name}.`;
    world.news.push({ day: world.day, kind: 'transferencia', clubIds: [buyer.id], text });
  }
}

/** a CPU faz propostas pelos jogadores do humano (os da lista de venda e, raramente, outros) */
export function bidsForHuman(world: World, rng: Rng): number {
  const human = world.humanClubId ? world.clubs[world.humanClubId] : null;
  if (!human) return 0;
  const pending = new Set(world.market.offers.filter((o) => o.status === 'pendente' && o.to === human.id).map((o) => o.playerId));
  const cpu = Object.values(world.clubs).filter((c) => c.id !== human.id && c.squad.length < MAX_SQUAD - 1);
  const findBuyer = (p: Player, amount: number): Club | null => {
    for (let i = 0; i < 40; i++) {
      const b = cpu[rng.int(0, cpu.length - 1)];
      const bud = transferBudget(world, b);
      if (bud.cash / (1 + TRANSFER_TAX) < amount || bud.wageRoom < playerWage(p.value)) continue;
      const lvl = clubLevel(world, b);
      if (lvl > ovr(p) + 3) continue; // não serviria nem como reserva útil
      if (ovr(p) > lvl + 8 && b.reputation < human.reputation - 6) continue; // o jogador não aceitaria
      return b;
    }
    return null;
  };
  let made = 0;
  for (const l of world.market.listings) {
    if (l.clubId !== human.id || pending.has(l.playerId)) continue;
    const p = world.players[l.playerId];
    if (!p) continue;
    const ratio = p.value / Math.max(0.05, l.price);
    if (!rng.chance(Math.max(0.04, Math.min(0.6, 0.3 * ratio * ratio)))) continue;
    const amount = roundMoney(l.price * rng.range(0.85, 1.02));
    const b = findBuyer(p, amount);
    if (b) { createOffer(world, p, b, amount, 0); made++; }
  }
  // de vez em quando, alguém quer um jogador que não está à venda
  if (rng.chance(0.04)) {
    const options = human.squad.map((id) => world.players[id]).filter((p) => p && !pending.has(p.id) && !listingOf(world, p.id) && ovr(p) >= 68);
    if (options.length) {
      const p = rng.pick(options);
      const amount = roundMoney(p.value * rng.range(1.1, 1.45));
      const b = findBuyer(p, amount);
      if (b) { createOffer(world, p, b, amount, 0); made++; }
    }
  }
  return made;
}

/** rotina diária da IA para todos os clubes da CPU */
export function runAI(world: World, rng: Rng, date: string, trainingCycles: number): AiStats {
  const stats: AiStats = { transfers: 0, offersToHuman: 0 };
  answerOffers(world);
  stats.offersToHuman += bidsForHuman(world, rng);
  const idx = indexBySector(world);
  const clubs = Object.values(world.clubs);
  rng.shuffle(clubs);
  for (const club of clubs) {
    if (!isCpu(world, club)) continue;
    if (world.day - club.lastTacticsReview >= 10) reviewTactics(world, club);
    aiTraining(world, club, rng, trainingCycles);
    if (rng.chance(0.3)) {
      manageListings(world, club, rng);
      if (forcedSale(world, club, rng, date)) stats.transfers++;
      tryBuy(world, club, rng, idx, date, stats);
      investInfrastructure(world, club);
      fillThinSquad(world, club, rng, date);
      if (club.squad.length > MAX_SQUAD) {
        // excesso extremo: lista os piores
        const worst = club.squad.map((id) => world.players[id]).sort((a, b) => ovr(a) - ovr(b))[0];
        listPlayer(world, worst, worst.value * 0.8);
      }
      refreshLineupIfBroken(world, club);
    }
  }
  return stats;
}

function refreshLineupIfBroken(world: World, club: Club): void {
  if (club.lineup.length !== 11 || club.lineup.some((id) => !club.squad.includes(id))) refreshLineup(world, club);
}

export { TRAINER_KINDS };
