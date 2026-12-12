// Gestão do clube do humano: diretoria (objetivo, confiança, demissão e propostas de emprego),
// estádio, patrocinadores, médico, advogado e nível do manager. Tudo puro (sem React).

import type { BoardState, Club, Player, SponsorDeal, World } from '../types';
import { clubLevel } from '../team/level';
import { sortTable } from '../competition/league';
import { LEAGUE_GATE, leagueMoney, round1, sponsorPerSeason } from '../economy/finance';
import { subRng } from '../rng';
import { ensureCareer, prepareHumanTraining } from './progress';

// ---------- diretoria ----------

export const BOARD = {
  start: 60,
  /** abaixo disso no fim da temporada: demissão */
  fireAtSeasonEnd: 20,
  /** jogos mínimos antes de uma demissão no meio da temporada */
  minMatches: 8,
};

export function ensureBoard(world: World): BoardState {
  const career = ensureCareer(world);
  career.board ??= { confidence: BOARD.start, objective: null, fired: null };
  return career.board;
}

/** objetivo calculado pela força do elenco (posição esperada na liga) */
export function computeObjective(world: World, clubId: string): number {
  const club = world.clubs[clubId];
  const lg = world.leagues.find((l) => l.id === club.leagueId);
  if (!lg) return 0;
  const ranked = lg.clubIds
    .map((id) => ({ id, lv: clubLevel(world, world.clubs[id]) + world.clubs[id].reputation * 0.05 }))
    .sort((a, b) => b.lv - a.lv);
  return ranked.findIndex((x) => x.id === clubId) + 1;
}

/** fixa o objetivo da temporada para o clube humano (não muda com contratações no meio do ano) */
export function fixObjective(world: World): void {
  const human = world.humanClubId;
  if (!human) return;
  const b = ensureBoard(world);
  if (b.objective?.season === world.season && b.objective.clubId === human) return;
  b.objective = { season: world.season, clubId: human, pos: computeObjective(world, human) };
}

/** multiplicadores por dificuldade: [ganho, perda] */
function boardMult(world: World): [number, number] {
  const d = world.settings.difficulty;
  return d === 1 ? [1.3, 0.6] : d === 3 ? [0.8, 1.4] : [1, 1];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** confiança depois de um jogo do humano */
export function boardAfterMatch(world: World, outcome: 'V' | 'E' | 'D', league: boolean): void {
  const b = ensureBoard(world);
  const [up, down] = boardMult(world);
  let delta = outcome === 'V' ? 3 * up : outcome === 'D' ? -3 * down : 0;
  if (league && b.objective) {
    const pos = humanPosition(world);
    const played = humanLeagueGames(world);
    if (pos > 0 && played >= 6) {
      const gap = pos - b.objective.pos;
      if (gap >= 4) delta -= Math.min(3, (gap - 3) * 0.5) * down; // muito abaixo do objetivo
      else if (gap <= -2) delta += 0.5 * up;
    }
  }
  b.confidence = round1(clamp(b.confidence + delta, 0, 100));
  if (b.confidence <= 0 && humanLeagueGames(world) >= BOARD.minMatches && !b.fired) fire(world);
}

function humanPosition(world: World): number {
  const human = world.humanClubId!;
  const club = world.clubs[human];
  const comp = club.leagueId ? world.competitions[club.leagueId] : undefined;
  if (!comp) return 0;
  return sortTable(comp, world.fixtures).findIndex((r) => r.club === human) + 1;
}

function humanLeagueGames(world: World): number {
  const human = world.humanClubId!;
  const club = world.clubs[human];
  const comp = club.leagueId ? world.competitions[club.leagueId] : undefined;
  return comp?.table.find((r) => r.club === human)?.p ?? 0;
}

/** fim de temporada: confiança pelo objetivo e pelos títulos; devolve true se o humano foi demitido */
export function boardSeasonEnd(world: World, position: number, objective: number, titles: number): boolean {
  const b = ensureBoard(world);
  const [up, down] = boardMult(world);
  const gap = position - objective;
  let delta = gap <= 0 ? (10 + Math.min(10, -gap * 3)) * up : -Math.min(40, gap * 6) * down;
  delta += titles * 6 * up;
  b.confidence = round1(clamp(b.confidence + delta, 0, 100));
  if (b.confidence < BOARD.fireAtSeasonEnd && !b.fired) {
    fire(world);
    return true;
  }
  // a nova temporada começa com a confiança um pouco mais perto do meio
  b.confidence = round1(b.confidence + (60 - b.confidence) * 0.25);
  return false;
}

/** orçamento para contratações: caixa menos uma reserva de 2 meses de salários */
export function transferBudget(world: World, club: Club): number {
  let wages = 0;
  for (const id of club.squad) wages += world.players[id]?.wage ?? 0;
  return round1(Math.max(0, club.cash - wages / 6));
}

// ---------- demissão e propostas ----------

export function fire(world: World): void {
  const human = world.humanClubId;
  if (!human) return;
  const b = ensureBoard(world);
  b.fired = { fromClub: human, offers: jobOffers(world, human), day: world.day };
  const club = world.clubs[human];
  world.news.push({ day: world.day, kind: 'diretoria', text: `A diretoria do ${club.name} demitiu o treinador. Outros clubes já fizeram propostas.`, clubIds: [human] });
}

/** clubes com liga e reputação um pouco abaixo da atual (os melhores primeiro) */
export function jobOffers(world: World, fromClub: string, n = 4): string[] {
  const rep = world.clubs[fromClub].reputation;
  const rng = subRng(world.seed, `emprego-${world.season}-${world.day}`);
  let pool = Object.values(world.clubs).filter((c) => c.leagueId && c.id !== fromClub && c.reputation <= rep - 3 && c.reputation >= rep - 25);
  if (pool.length < n) pool = Object.values(world.clubs).filter((c) => c.leagueId && c.id !== fromClub).sort((a, b) => a.reputation - b.reputation).slice(0, 20);
  const picked: Club[] = [];
  const left = [...pool];
  while (picked.length < n && left.length) picked.push(left.splice(rng.int(0, left.length - 1), 1)[0]);
  return picked.sort((a, b) => b.reputation - a.reputation).map((c) => c.id);
}

/** o humano assume outro clube (depois de demitido); o técnico de lá vai para o antigo */
export function acceptJob(world: World, clubId: string): void {
  const oldId = world.humanClubId;
  const target = world.clubs[clubId];
  if (!oldId || !target || oldId === clubId) return;
  const old = world.clubs[oldId];
  const me = world.managers[old.managerId];
  const cpu = world.managers[target.managerId];
  old.managerId = cpu.id;
  cpu.clubId = old.id;
  target.managerId = me.id;
  me.clubId = target.id;
  world.humanClubId = target.id;

  // negociações do antigo clube em nome do humano são canceladas; a CPU cuida do resto
  for (const o of world.market.offers) if (o.status === 'pendente' && o.from === old.id) o.status = 'cancelada';
  for (const t of old.trainers) t.playerId = null;
  for (const t of target.trainers) t.playerId = null;

  const career = ensureCareer(world);
  career.autoTraining = true;
  career.scout = null;
  career.sponsor = null;
  career.jobs = [...(career.jobs ?? []), { clubId: target.id, season: world.season }];
  const b = ensureBoard(world);
  b.fired = null;
  b.confidence = 55;
  b.objective = null;
  fixObjective(world);
  prepareHumanTraining(world);
  world.news.push({ day: world.day, kind: 'diretoria', text: `${me.name} é o novo treinador do ${target.name}.`, clubIds: [target.id, old.id] });
}

// ---------- nível do manager ----------

/** xp acumulado para chegar ao nível L (1 → 0, 2 → 100, 3 → 300, 4 → 600...) */
export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export function levelForXp(xp: number): number {
  let l = 1;
  while (xpForLevel(l + 1) <= xp) l++;
  return l;
}

export const XP = { win: 10, draw: 4, objective: 60, title: 80, cup: 40, continental: 80 };
/** créditos ganhos a cada nível */
export const LEVEL_CREDITS = 2;

/** soma xp; devolve quantos níveis subiu */
export function addXp(world: World, amount: number): number {
  const career = ensureCareer(world);
  career.xp = (career.xp ?? 0) + Math.round(amount);
  const before = career.level ?? 1;
  const after = levelForXp(career.xp);
  career.level = after;
  if (after > before) {
    career.credits += (after - before) * LEVEL_CREDITS;
    const human = world.humanClubId;
    world.news.push({ day: world.day, kind: 'premio', text: `⭐ Você subiu para o nível ${after} de manager (+${(after - before) * LEVEL_CREDITS} créditos).`, clubIds: human ? [human] : [] });
  }
  return after - before;
}

export function managerLevel(world: World): number {
  return world.career?.level ?? 1;
}

/** jogadores à venda ao mesmo tempo: 4, +1 a cada 4 níveis (máx. 7) */
export function sellSlots(world: World): number {
  return Math.min(7, 4 + Math.floor((managerLevel(world) - 1) / 4));
}

// ---------- estádio ----------

export const STADIUM = { maxLevel: 6, seatsPerLevel: 5000, minPrice: -5, maxPrice: 5 };

export function expansionCost(club: Club): number {
  const gate = LEAGUE_GATE[club.leagueId ?? club.group] ?? 0.3;
  return round1(2 + (STADIUM.seatsPerLevel / 1000) * 1.2 * Math.max(0.35, gate) * (1 + club.stadium.level * 0.15));
}

export function expandStadium(world: World): string | null {
  const club = world.humanClubId ? world.clubs[world.humanClubId] : null;
  if (!club) return 'Sem clube';
  if (club.stadium.level >= STADIUM.maxLevel) return 'O estádio já está no nível máximo';
  const cost = expansionCost(club);
  if (club.cash < cost) return 'Dinheiro insuficiente';
  club.cash = round1(club.cash - cost);
  club.finance.season.upkeep += cost;
  club.stadium.level++;
  club.stadium.capacity += STADIUM.seatsPerLevel;
  return null;
}

export function setTicketPrice(world: World, price: number): void {
  const club = world.humanClubId ? world.clubs[world.humanClubId] : null;
  if (!club) return;
  club.stadium.ticketPrice = clamp(Math.round(price), STADIUM.minPrice, STADIUM.maxPrice);
}

// ---------- patrocinadores ----------

const BRANDS = ['Volta Energia', 'Banco Horizonte', 'TecnoNorte', 'Aurora Seguros', 'Mar Azul Telecom', 'Rota Logística',
  'Prisma Bets', 'Grão Dourado', 'Nimbus Air', 'Ferro & Aço', 'Pulso Esportes', 'Lume Tech'];

/** propostas de patrocínio da temporada (determinísticas por clube e temporada) */
export function sponsorOffers(world: World, club: Club): SponsorDeal[] {
  const base = sponsorPerSeason(world, club);
  const rng = subRng(world.seed, `patrocinio-${world.season}-${club.id}`);
  const names = [...BRANDS];
  const name = () => names.splice(rng.int(0, names.length - 1), 1)[0];
  const r = (v: number) => round1(v);
  return [
    { name: name(), kind: 'fixo', fixed: r(base * 1.05), perWin: 0, objectiveBonus: 0, titleBonus: 0, untilSeason: world.season },
    { name: name(), kind: 'vitoria', fixed: r(base * 0.7), perWin: r((base * 0.55) / 20), objectiveBonus: 0, titleBonus: r(base * 0.25), untilSeason: world.season + 1 },
    { name: name(), kind: 'objetivo', fixed: r(base * 0.8), perWin: 0, objectiveBonus: r(base * 0.45), titleBonus: r(base * 0.2), untilSeason: world.season + 2 },
  ];
}

/** sem contrato: patrocínio pontual menor */
export function defaultSponsor(world: World, club: Club): SponsorDeal {
  return { name: 'Patrocínios pontuais', kind: 'pontual', fixed: round1(sponsorPerSeason(world, club) * 0.85), perWin: 0, objectiveBonus: 0, titleBonus: 0, untilSeason: world.season };
}

/** contrato vigente do humano (null se não há ou venceu) */
export function activeSponsor(world: World): SponsorDeal | null {
  const s = world.career?.sponsor;
  return s && s.untilSeason >= world.season ? s : null;
}

export function signSponsor(world: World, index: number): string | null {
  const club = world.humanClubId ? world.clubs[world.humanClubId] : null;
  if (!club) return 'Sem clube';
  if (activeSponsor(world)) return 'Você já tem um contrato em vigor';
  const deal = sponsorOffers(world, club)[index];
  if (!deal) return 'Proposta inválida';
  ensureCareer(world).sponsor = deal;
  world.news.push({ day: world.day, kind: 'diretoria', text: `${club.name} fecha patrocínio com ${deal.name}.`, clubIds: [club.id] });
  return null;
}

function payBonus(club: Club, amount: number): void {
  if (amount <= 0) return;
  club.cash = round1(club.cash + amount);
  club.finance.season.sponsor += amount;
}

export function sponsorAfterWin(world: World): void {
  const s = activeSponsor(world);
  const club = world.humanClubId ? world.clubs[world.humanClubId] : null;
  if (s && club) payBonus(club, s.perWin);
}

/** bônus de fim de temporada; devolve o valor pago */
export function sponsorSeasonEnd(world: World, objectiveMet: boolean, titles: number): number {
  const s = activeSponsor(world);
  const club = world.humanClubId ? world.clubs[world.humanClubId] : null;
  if (!s || !club) return 0;
  const v = round1((objectiveMet ? s.objectiveBonus : 0) + titles * s.titleBonus);
  payBonus(club, v);
  return v;
}

// ---------- médico ----------

export const DOCTOR = { treatCost: 2, physioCost: 1, physioGain: 15 };

/** risco relativo de lesão no próximo jogo (1 = normal) */
export function injuryRisk(p: Player): number {
  return ((2 - p.fitness / 100) * (0.5 + p.injuryProne)) / 1.0;
}

export function riskLabel(p: Player): 'baixo' | 'médio' | 'alto' {
  const r = injuryRisk(p);
  return r >= 1.2 ? 'alto' : r >= 0.85 ? 'médio' : 'baixo';
}

/** tratamento intensivo: corta pela metade o tempo de recuperação (1 vez por lesão) */
export function treatInjury(world: World, playerId: number): string | null {
  const p = world.players[playerId];
  const career = ensureCareer(world);
  if (!p || p.clubId !== world.humanClubId) return 'Jogador não é do seu clube';
  if (!p.injury) return 'Jogador não está lesionado';
  if (p.injury.treated) return 'Esta lesão já foi tratada';
  if (career.credits < DOCTOR.treatCost) return 'Créditos insuficientes';
  career.credits -= DOCTOR.treatCost;
  p.injury.days = Math.max(1, Math.ceil(p.injury.days / 2));
  p.injury.treated = true;
  return null;
}

/** fisioterapia: todo o elenco recupera condição física (1 vez por dia de jogo) */
export function physio(world: World): string | null {
  const club = world.humanClubId ? world.clubs[world.humanClubId] : null;
  const career = ensureCareer(world);
  if (!club) return 'Sem clube';
  if (career.physioDay === world.day) return 'A fisioterapia já foi usada hoje';
  if (career.credits < DOCTOR.physioCost) return 'Créditos insuficientes';
  career.credits -= DOCTOR.physioCost;
  career.physioDay = world.day;
  for (const id of club.squad) {
    const p = world.players[id];
    if (p) p.fitness = Math.min(100, p.fitness + DOCTOR.physioGain);
  }
  return null;
}

// ---------- advogado ----------

export function lawyerAvailable(world: World): boolean {
  return world.career?.lawyerSeason !== world.season;
}

/** recurso: anula a suspensão de um jogador (1 vez por temporada) */
export function appealSuspension(world: World, playerId: number): string | null {
  const p = world.players[playerId];
  if (!p || p.clubId !== world.humanClubId) return 'Jogador não é do seu clube';
  if (p.suspension <= 0) return 'Jogador não está suspenso';
  if (!lawyerAvailable(world)) return 'O advogado já foi usado nesta temporada';
  ensureCareer(world).lawyerSeason = world.season;
  p.suspension = 0;
  return null;
}

/** fator econômico da liga do clube (para a UI) */
export function moneyFactor(club: Club): number {
  return leagueMoney(club);
}
