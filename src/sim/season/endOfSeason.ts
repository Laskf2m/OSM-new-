// Virada de temporada: arquivo, prêmios, reputação, envelhecimento, aposentadorias,
// revelações (regens), salários, finanças e calendário novo.

import { createRng, type Rng } from '../rng';
import type { Attr, Club, Player, SeasonArchive, World } from '../types';
import { sortTable } from '../competition/league';
import { emptyBook, expectedRevenue, leaguePrize, round1 } from '../economy/finance';
import { ovr } from '../player/ratings';
import { playerValue, playerWage } from '../player/value';
import { ATTR_OF } from '../team/formations';
import { teamRatings } from '../team/lineup';
import { makeYouth } from './youth';
import { fillThinSquad, reviewTactics } from '../ai/ai';
import { emptyStats } from '../data/generate';
import { setupSeason } from './setup';
import { giveShirt, unlistPlayer } from '../market/market';
import { talentFactor, updateTalentPressure } from './talent';
import { computeAwards } from './awards';
import { computeQualification } from '../competition/cups';

export interface SeasonEndReport {
  archive: SeasonArchive;
  retired: { id: number; name: string; clubId: string | null; age: number; ovr: number }[];
  youth: number;
}

function archiveSeason(world: World): SeasonArchive {
  const a: SeasonArchive = { season: world.season, champions: {}, topScorers: {}, names: {}, awards: computeAwards(world) };
  for (const comp of Object.values(world.competitions)) {
    a.names![comp.id] = comp.name;
    if (comp.kind === 'league') {
      const t = sortTable(comp, world.fixtures);
      a.champions[comp.id] = t[0]?.club ?? '';
    } else if (comp.champion) a.champions[comp.id] = comp.champion;
    const top = Object.entries(comp.scorers).sort((x, y) => y[1] - x[1])[0];
    if (top) {
      const p = world.players[+top[0]];
      a.topScorers[comp.id] = { playerId: +top[0], name: p?.name ?? '?', clubId: p?.clubId ?? null, goals: top[1] };
    }
  }
  return a;
}

function prizesAndReputation(world: World): void {
  for (const comp of Object.values(world.competitions)) {
    if (comp.kind !== 'league') continue;
    const table = sortTable(comp, world.fixtures);
    // posição esperada pela força do elenco
    const strength = comp.clubs
      .map((id) => ({ id, o: teamRatings(world.players, world.clubs[id].tactics.formation, world.clubs[id].lineup).overall }))
      .sort((x, y) => y.o - x.o);
    table.forEach((row, i) => {
      const club = world.clubs[row.club];
      const prize = leaguePrize(world, comp.id, i + 1, table.length);
      club.cash = round1(club.cash + prize);
      club.finance.season.prize += prize;
      const expected = strength.findIndex((x) => x.id === row.club);
      let delta = Math.max(-3, Math.min(3, (expected - i) * 0.35));
      if (i === 0) delta += 1;
      delta += (club.baseReputation - club.reputation) * 0.08;
      club.reputation = Math.max(40, Math.min(99, Math.round((club.reputation + delta) * 10) / 10));
    });
  }
}

const SECONDARY: Attr[] = ['ata', 'def', 'med'];

/** evolução natural/declínio de fim de temporada (antes de fazer aniversário) */
export function developPlayer(p: Player, rng: Rng, talent = 1): void {
  const main = ATTR_OF[p.pos];
  const cur = p[main];
  const gap = p.potential - cur;
  const a = p.age;
  let g = 0;
  // quem já evoluiu muito no treino evolui menos naturalmente
  const trained = Math.floor(p.seasonGain / 2);
  if (a <= 20) g = Math.max(0, Math.min(gap, rng.int(0, 2) - trained));
  else if (a <= 23) g = Math.max(0, Math.min(gap, rng.int(0, 1) - trained));
  else if (a <= 27) g = Math.max(0, Math.min(gap, rng.chance(0.3) ? 1 : 0));
  else if (a <= 30) g = rng.chance(0.4) ? -1 : 0;
  else if (a === 31) g = -rng.int(0, 2);
  else if (a <= 33) g = -rng.int(1, 3);
  else g = -rng.int(2, 4);
  if (g > 0 && talent < 1 && !rng.chance(talent)) g = 0;
  else if (g >= 0 && talent > 1 && gap > g && a <= 27 && rng.chance(talent - 1)) g++;
  g = Math.max(g, -cur + 30);
  p[main] = Math.max(30, Math.min(99, cur + g));
  if (g < 0) {
    for (const k of SECONDARY) if (k !== main) p[k] = Math.max(5, p[k] - rng.int(0, -g));
  } else if (g > 0 && rng.chance(0.5)) {
    const k = rng.pick(SECONDARY.filter((x) => x !== main));
    p[k] = Math.min(99, p[k] + 1);
  }
  // potencial: depois dos 27 converge para o atual
  if (a >= 28) p.potential = Math.max(p[main], p.potential - (a >= 30 ? 3 : 1));
  if (p.potential < p[main]) p.potential = p[main];
}

function retirementChance(p: Player): number {
  const a = p.age;
  let c = a >= 39 ? 1 : a >= 37 ? 0.7 : a >= 35 ? 0.45 : a >= 34 ? 0.3 : a >= 33 ? 0.15 : a >= 32 ? 0.08 : 0;
  if (a >= 30 && ovr(p) < 70) c += 0.2;
  return Math.min(1, c);
}

function removePlayer(world: World, p: Player): void {
  const club = p.clubId ? world.clubs[p.clubId] : null;
  if (club) {
    club.squad = club.squad.filter((id) => id !== p.id);
    club.lineup = club.lineup.filter((id) => id !== p.id);
    club.bench = club.bench.filter((id) => id !== p.id);
    for (const t of club.trainers) if (t.playerId === p.id) t.playerId = null;
  }
  unlistPlayer(world, p.id);
  delete world.players[p.id];
}

function awardNews(world: World, a: SeasonArchive): void {
  const aw = a.awards;
  if (!aw) return;
  const club = (id: string | null) => (id ? world.clubs[id]?.name ?? '' : 'sem clube');
  const gold = aw.ballonDor[0];
  if (gold) world.news.push({ day: world.day, kind: 'premio', text: `🏅 Bola de Ouro: ${gold.name} (${club(gold.clubId)}).`, clubIds: gold.clubId ? [gold.clubId] : [] });
  if (aw.goldenBoot) world.news.push({ day: world.day, kind: 'premio', text: `👟 Chuteira de Ouro: ${aw.goldenBoot.name} (${club(aw.goldenBoot.clubId)}), ${aw.goldenBoot.value} gols.`, clubIds: aw.goldenBoot.clubId ? [aw.goldenBoot.clubId] : [] });
  if (aw.revelation) world.news.push({ day: world.day, kind: 'premio', text: `🌟 Revelação: ${aw.revelation.name} (${club(aw.revelation.clubId)}).`, clubIds: aw.revelation.clubId ? [aw.revelation.clubId] : [] });
}

/** encerra a temporada atual e prepara a próxima */
export function startNextSeason(world: World): SeasonEndReport {
  const rng = createRng(world.rng);
  const archive = archiveSeason(world);
  world.archive.push(archive);
  // vagas nas continentais da próxima temporada (pela tabela final e pela copa)
  world.qualification = computeQualification(world);
  awardNews(world, archive);
  prizesAndReputation(world);

  // distribuição de talento: compara com o início do mundo
  const all = Object.values(world.players);
  updateTalentPressure(world);
  // regens: leve correção imediata (sem acumular), o grosso do controle é na evolução
  const potShift = Math.max(-2, Math.min(2, (1 - world.talentPressure.p80) * 6));

  const retired: SeasonEndReport['retired'] = [];
  for (const p of all) {
    // histórico da temporada
    if (p.stats.apps > 0 || p.clubId) {
      p.history.push({
        season: world.season, clubId: p.clubId ?? '', ovr: ovr(p), apps: p.stats.apps, goals: p.stats.goals,
        assists: p.stats.assists, avgRating: p.stats.apps ? Math.round((p.stats.ratingSum / p.stats.apps) * 100) / 100 : 0,
      });
      if (p.history.length > 25) p.history.shift();
    }
    developPlayer(p, rng, talentFactor(world, ovr(p)));
    p.age++;
    p.seasonGain = 0;
    p.stats = emptyStats();
    p.fitness = 100;
    p.morale = 65;
    p.form = [];
    p.injury = null;
    p.suspension = 0;
    p.yellowAcc = {};
    if (rng.chance(retirementChance(p))) {
      retired.push({ id: p.id, name: p.name, clubId: p.clubId, age: p.age, ovr: ovr(p) });
      removePlayer(world, p);
      continue;
    }
    p.value = playerValue(p);
    p.wage = playerWage(p.value);
    if (p.contractUntil <= world.season) p.contractUntil = world.season + rng.int(1, 4);
  }

  world.season++;
  const date = `${world.season}-07-15`;
  let youth = 0;
  for (const club of Object.values(world.clubs)) {
    const formador = world.managers[club.managerId]?.personality === 'formador';
    const n = 1 + (formador ? 1 : 0) + (rng.chance(0.5) ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const p = makeYouth(world, rng, club, potShift);
      world.players[p.id] = p;
      club.squad.push(p.id);
      giveShirt(world, club, p);
      youth++;
    }
    trimSquad(world, club);
    fillThinSquad(world, club, rng, date);
    // CPU com caixa muito acima da receita: a diretoria gasta parte do excedente (evita clubes bilionários)
    if (club.id !== world.humanClubId) {
      const rev = expectedRevenue(world, club);
      // rede de segurança: a diretoria renegocia dívidas maiores que 1 receita anual
      if (club.cash < -rev) club.cash = round1(-rev);
      const excess = club.cash - 1.2 * rev;
      if (excess > 0) {
        const spent = round1(excess * 0.5);
        club.cash = round1(club.cash - spent);
        club.finance.season.upkeep += spent;
      }
    }
    club.finance.lastSeason = club.finance.season;
    club.finance.season = emptyBook();
    club.lastTacticsReview = -99;
    if (club.id !== world.humanClubId) reviewTactics(world, club);
    else club.lineup = club.lineup.filter((id) => club.squad.includes(id));
  }

  for (const r of retired) {
    if (r.ovr >= 84 || r.clubId === world.humanClubId) {
      world.news.push({ day: 0, kind: 'geral', text: `${r.name} se aposenta aos ${r.age} anos.`, clubIds: r.clubId ? [r.clubId] : [] });
    }
  }

  // mercado: limpa listas e propostas antigas
  world.market.listings = world.market.listings.filter((l) => world.players[l.playerId]);
  world.market.offers = world.market.offers.filter((o) => o.status === 'pendente' && world.players[o.playerId]);
  if (world.news.length > 400) world.news.splice(0, world.news.length - 400);

  setupSeason(world, rng);
  world.rng = rng.state();
  return { archive, retired, youth };
}

/** elenco acima de 30: dispensa os piores (os mais velhos primeiro) */
function trimSquad(world: World, club: Club): void {
  if (club.squad.length <= 28) return;
  // nota de "manter": overall + promessa (potencial) − peso da idade
  const keep = (p: Player) => ovr(p) + Math.max(0, p.potential - ovr(p)) * 0.4 - Math.max(0, p.age - 29) * 1.5;
  const ranked = club.squad.map((id) => world.players[id]).sort((a, b) => keep(a) - keep(b));
  const excess = club.squad.length - 28;
  for (const p of ranked.slice(0, excess)) {
    // não dispensa goleiro se ficar com menos de 2
    if (p.pos === 'GL' && club.squad.filter((id) => world.players[id].pos === 'GL').length <= 2) continue;
    removePlayer(world, p);
  }
}
