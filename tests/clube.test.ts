// Marco 7: diretoria, demissão, estádio, patrocínio, médico, advogado e nível do manager.
import { describe, expect, it } from 'vitest';
import { loadRawData } from '../scripts/node-data';
import { createWorld } from '../src/sim/data/build';
import { advanceDay, isSeasonOver } from '../src/sim/world';
import { boardObjective, leaguePosition, startCareer } from '../src/sim/career/career';
import { careerSeasonEnd } from '../src/sim/career/progress';
import {
  acceptJob, addXp, appealSuspension, boardAfterMatch, ensureBoard, expandStadium, expansionCost, levelForXp,
  physio, sellSlots, setTicketPrice, signSponsor, sponsorOffers, STADIUM, treatInjury, xpForLevel,
} from '../src/sim/career/club';
import { gatePerHomeGame, humanSponsorPerSeason, occupancy } from '../src/sim/economy/finance';
import { startNextSeason } from '../src/sim/season/endOfSeason';
import type { World } from '../src/sim/types';

const raw = loadRawData();

function newCareer(seed: number, clubName = 'Brighton'): World {
  const w = createWorld(raw, { seed });
  const club = Object.values(w.clubs).find((c) => c.name.includes(clubName))!;
  startCareer(w, club.id, 'Teste');
  return w;
}

describe('diretoria', () => {
  it('objetivo fica fixo na temporada e a confiança reage aos resultados', () => {
    const w = newCareer(21);
    const b = ensureBoard(w);
    const obj = boardObjective(w, w.humanClubId!);
    expect(b.objective?.pos).toBe(obj);
    // o elenco muda, o objetivo não
    const club = w.clubs[w.humanClubId!];
    const best = club.squad.slice(0, 5);
    for (const id of best) w.players[id].ata = w.players[id].def = w.players[id].med = 40;
    expect(boardObjective(w, club.id)).toBe(obj);
    const c0 = b.confidence;
    boardAfterMatch(w, 'V', false);
    expect(b.confidence).toBeGreaterThan(c0);
    boardAfterMatch(w, 'D', false);
    boardAfterMatch(w, 'D', false);
    expect(b.confidence).toBeLessThan(c0);
  });

  it('confiança baixa no fim da temporada demite; o humano assume outro clube e o save continua', () => {
    const w = newCareer(22);
    while (!isSeasonOver(w)) advanceDay(w);
    const human = w.humanClubId!;
    ensureBoard(w).confidence = 5;
    const pos = Math.max(leaguePosition(w, human), 15);
    const r = careerSeasonEnd(w, pos, 3);
    expect(r.fired).toBe(true);
    const fired = ensureBoard(w).fired!;
    expect(fired.offers.length).toBeGreaterThan(0);
    for (const id of fired.offers) expect(w.clubs[id].leagueId).toBeTruthy();
    startNextSeason(w);
    const target = fired.offers[0];
    const oldMgr = w.clubs[target].managerId;
    const me = w.clubs[human].managerId;
    acceptJob(w, target);
    expect(w.humanClubId).toBe(target);
    expect(w.clubs[target].managerId).toBe(me);
    expect(w.clubs[human].managerId).toBe(oldMgr);
    expect(w.managers[me].clubId).toBe(target);
    expect(w.managers[oldMgr].clubId).toBe(human);
    expect(ensureBoard(w).fired).toBeNull();
    expect(ensureBoard(w).objective?.clubId).toBe(target);
    // o jogo continua normalmente no clube novo
    for (let i = 0; i < 5; i++) advanceDay(w);
    expect(w.clubs[target].trainers.some((t) => t.playerId !== null)).toBe(true);
  }, 30000);
});

describe('nível do manager', () => {
  it('xp sobe de nível, dá créditos e libera vagas de venda', () => {
    const w = newCareer(23);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(xpForLevel(3))).toBe(3);
    expect(levelForXp(xpForLevel(3) - 1)).toBe(2);
    const c0 = w.career!.credits;
    expect(sellSlots(w)).toBe(4);
    const up = addXp(w, xpForLevel(5));
    expect(up).toBe(4);
    expect(w.career!.level).toBe(5);
    expect(w.career!.credits).toBe(c0 + 8);
    expect(sellSlots(w)).toBe(5);
  });

  it('vitórias dão xp durante a temporada', () => {
    const w = newCareer(24, 'Manchester City');
    for (let i = 0; i < 10; i++) advanceDay(w);
    expect(w.career!.xp ?? 0).toBeGreaterThan(0);
  });
});

describe('estádio e patrocínio', () => {
  it('ampliar o estádio custa dinheiro e aumenta a capacidade; preço mexe na ocupação', () => {
    const w = newCareer(25);
    const club = w.clubs[w.humanClubId!];
    club.cash = 200;
    const cap = club.stadium.capacity;
    const cost = expansionCost(club);
    expect(expandStadium(w)).toBeNull();
    expect(club.stadium.capacity).toBe(cap + STADIUM.seatsPerLevel);
    expect(club.cash).toBeCloseTo(200 - cost, 1);
    const occ0 = occupancy(club);
    setTicketPrice(w, 5);
    expect(occupancy(club)).toBeLessThan(occ0);
    setTicketPrice(w, 99);
    expect(club.stadium.ticketPrice).toBe(5);
    setTicketPrice(w, -5);
    expect(gatePerHomeGame(club)).toBeGreaterThan(0);
    club.cash = 0;
    expect(expandStadium(w)).toBe('Dinheiro insuficiente');
  });

  it('assinar patrocínio muda a receita e paga bônus por vitória', () => {
    const w = newCareer(26, 'Manchester City');
    const club = w.clubs[w.humanClubId!];
    const before = humanSponsorPerSeason(w, club);
    const offers = sponsorOffers(w, club);
    expect(offers.length).toBe(3);
    expect(signSponsor(w, 1)).toBeNull();
    expect(signSponsor(w, 0)).toBe('Você já tem um contrato em vigor');
    expect(humanSponsorPerSeason(w, club)).toBeCloseTo(offers[1].fixed, 2);
    expect(offers[1].fixed).not.toBeCloseTo(before, 2);
    const sp0 = club.finance.season.sponsor;
    for (let i = 0; i < 6; i++) advanceDay(w);
    expect(club.finance.season.sponsor).toBeGreaterThan(sp0);
  });
});

describe('médico e advogado', () => {
  it('tratamento corta a lesão pela metade (1 vez) e a fisioterapia recupera o elenco', () => {
    const w = newCareer(27);
    const club = w.clubs[w.humanClubId!];
    const p = w.players[club.squad[0]];
    p.injury = { days: 20, kind: 'muscular' };
    const c0 = w.career!.credits;
    expect(treatInjury(w, p.id)).toBeNull();
    expect(p.injury.days).toBe(10);
    expect(w.career!.credits).toBe(c0 - 2);
    expect(treatInjury(w, p.id)).toBe('Esta lesão já foi tratada');
    for (const id of club.squad) w.players[id].fitness = 50;
    expect(physio(w)).toBeNull();
    expect(w.players[club.squad[1]].fitness).toBe(65);
    expect(physio(w)).toBe('A fisioterapia já foi usada hoje');
  });

  it('advogado anula uma suspensão por temporada', () => {
    const w = newCareer(28);
    const club = w.clubs[w.humanClubId!];
    const [a, b] = [w.players[club.squad[2]], w.players[club.squad[3]]];
    a.suspension = 2; b.suspension = 1;
    expect(appealSuspension(w, a.id)).toBeNull();
    expect(a.suspension).toBe(0);
    expect(appealSuspension(w, b.id)).toBe('O advogado já foi usado nesta temporada');
  });
});
