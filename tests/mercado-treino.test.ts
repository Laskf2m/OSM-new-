// Marco 5: treino e mercado do humano (créditos, olheiro, compra, propostas, vendas).
import { describe, expect, it } from 'vitest';
import { loadRawData } from '../scripts/node-data';
import { createWorld } from '../src/sim/data/build';
import { advanceDay } from '../src/sim/world';
import { startCareer } from '../src/sim/career/career';
import { START_CREDITS } from '../src/sim/career/progress';
import { instantTraining, setTrainee, unlockUniversal, UNIVERSAL_COST, upgradeTrainingCenter, trainingCenterCost } from '../src/sim/career/trainingActions';
import { defaultScoutFilters, matchesFilters, potentialRange, startScout } from '../src/sim/career/scout';
import {
  acceptIncoming, buyBlock, buyNow, incomingOffers, listForSale, makeOffer, sellBlock, totalCost, HUMAN_MIN_SQUAD,
} from '../src/sim/career/transfers';
import { listPlayer } from '../src/sim/market/market';
import { ovr } from '../src/sim/player/ratings';
import type { World } from '../src/sim/types';

const raw = loadRawData();

function newCareer(seed: number, clubName = 'Brighton'): World {
  const w = createWorld(raw, { seed });
  const club = Object.values(w.clubs).find((c) => c.name.includes(clubName))!;
  startCareer(w, club.id, 'Teste');
  return w;
}

describe('treino do humano', () => {
  it('começa com créditos e o auxiliar escolhe os treinados', () => {
    const w = newCareer(11);
    const club = w.clubs[w.humanClubId!];
    expect(w.career!.credits).toBe(START_CREDITS);
    expect(w.career!.autoTraining).toBe(true);
    expect(club.trainers.filter((t) => t.playerId !== null).length).toBeGreaterThanOrEqual(3);
  });

  it('treino instantâneo gasta 1 crédito e fica registrado', () => {
    const w = newCareer(12);
    const club = w.clubs[w.humanClubId!];
    const idx = club.trainers.findIndex((t) => t.playerId !== null);
    const out = instantTraining(w, idx);
    expect(typeof out).toBe('object');
    expect(w.career!.credits).toBe(START_CREDITS - 1);
    expect(w.career!.trainingLog.length).toBe(1);
  });

  it('escolha manual desliga o auxiliar e é mantida nos dias seguintes', () => {
    const w = newCareer(13);
    const club = w.clubs[w.humanClubId!];
    const gk = club.trainers.findIndex((t) => t.kind === 'GOL');
    const keepers = club.squad.map((id) => w.players[id]).filter((p) => p.pos === 'GL');
    const pick = keepers[keepers.length - 1];
    expect(setTrainee(w, gk, pick.id)).toBeNull();
    expect(w.career!.autoTraining).toBe(false);
    advanceDay(w);
    advanceDay(w);
    expect(club.trainers[gk].playerId).toBe(pick.id);
    expect(w.career!.trainingLog.some((e) => e.playerId === pick.id)).toBe(true);
    // professor de goleiros não aceita atacante
    const striker = club.squad.find((id) => w.players[id].pos === 'AT')!;
    expect(setTrainee(w, gk, striker)).not.toBeNull();
  });

  it('treinador universal custa créditos; centro de treino custa dinheiro', () => {
    const w = newCareer(14);
    const club = w.clubs[w.humanClubId!];
    expect(unlockUniversal(w)).not.toBeNull(); // só 10 créditos
    w.career!.credits = UNIVERSAL_COST;
    expect(unlockUniversal(w)).toBeNull();
    expect(club.trainers.some((t) => t.kind === 'UNI')).toBe(true);
    expect(w.career!.credits).toBe(0);
    club.cash = 100;
    const cost = trainingCenterCost(club);
    const lvl = club.trainingLevel;
    expect(upgradeTrainingCenter(w)).toBeNull();
    expect(club.trainingLevel).toBe(lvl + 1);
    expect(club.cash).toBeCloseTo(100 - cost, 1);
  });
});

describe('olheiro', () => {
  it('termina depois de 1 dia e respeita os filtros', () => {
    const w = newCareer(15);
    const f = { ...defaultScoutFilters(), sector: 'ATA' as const, minOvr: 70, maxOvr: 84, maxAge: 23 };
    expect(startScout(w, f)).toBeNull();
    expect(w.career!.scout!.results).toBeNull();
    advanceDay(w);
    const res = w.career!.scout!.results!;
    expect(res.length).toBeGreaterThan(0);
    for (const id of res) {
      const p = w.players[id];
      expect(matchesFilters(w, p, f)).toBe(true);
      const [lo, hi] = potentialRange(p, w.potMax);
      expect(p.potential).toBeGreaterThanOrEqual(lo);
      expect(p.potential).toBeLessThanOrEqual(Math.max(hi, ovr(p)));
    }
  });

  it('com 1 crédito termina na hora', () => {
    const w = newCareer(16);
    expect(startScout(w, defaultScoutFilters(), true)).toBeNull();
    expect(w.career!.scout!.results!.length).toBeGreaterThan(0);
    expect(w.career!.credits).toBe(START_CREDITS - 1);
  });
});

describe('mercado do humano', () => {
  it('compra imediata pelo preço da lista (com 10% de comissões)', () => {
    const w = newCareer(17);
    const me = w.clubs[w.humanClubId!];
    const target = Object.values(w.players).find((p) => p.clubId && p.clubId !== me.id && ovr(p) >= 72 && ovr(p) <= 76 && p.value < 8)!;
    listPlayer(w, target, target.value);
    me.cash = 50;
    const fee = w.market.listings.find((l) => l.playerId === target.id)!.price;
    expect(buyNow(w, target)).toBeNull();
    expect(target.clubId).toBe(me.id);
    expect(me.cash).toBeCloseTo(50 - totalCost(fee), 1);
    expect(w.market.history.at(-1)!.to).toBe(me.id);
  });

  it('sem dinheiro a compra é bloqueada', () => {
    const w = newCareer(18);
    const me = w.clubs[w.humanClubId!];
    me.cash = 0.1;
    const target = Object.values(w.players).find((p) => p.clubId && p.clubId !== me.id && p.value > 5)!;
    expect(buyBlock(w, target, target.value)).toMatch(/insuficiente/);
  });

  it('proposta é respondida quando o dia avança', () => {
    const w = newCareer(19);
    const me = w.clubs[w.humanClubId!];
    me.cash = 200;
    const target = Object.values(w.players).find((p) => p.clubId && p.clubId !== me.id && ovr(p) >= 74 && ovr(p) <= 78)!;
    const o = makeOffer(w, target, target.value * 3);
    expect(typeof o).toBe('object');
    if (typeof o === 'string') return;
    expect(o.status).toBe('pendente');
    const news = w.news.length;
    advanceDay(w);
    expect(o.status).not.toBe('pendente');
    expect(w.news.slice(news).some((n) => n.clubIds?.includes(me.id) && n.text.includes(target.name))).toBe(true);
    if (o.status === 'aceita') expect(target.clubId).toBe(me.id);
  });

  it('jogador à venda recebe propostas da CPU e a venda funciona', () => {
    const w = newCareer(20);
    const me = w.clubs[w.humanClubId!];
    const reserves = me.squad.map((id) => w.players[id]).filter((p) => !me.lineup.includes(p.id) && sellBlock(w, p) === null);
    const p = reserves.sort((a, b) => ovr(b) - ovr(a))[0];
    expect(listForSale(w, p, p.value)).toBeNull();
    let days = 0;
    while (incomingOffers(w).length === 0 && days < 30) { advanceDay(w); days++; }
    const offers = incomingOffers(w);
    expect(offers.length, `nenhuma proposta em ${days} dias`).toBeGreaterThan(0);
    const o = offers[0];
    expect(o.amount).toBeGreaterThan(p.value * 0.7);
    const cash = me.cash;
    expect(acceptIncoming(w, o)).toBeNull();
    expect(p.clubId).toBe(o.from);
    expect(me.cash).toBeCloseTo(cash + o.amount, 1);
  });

  it('não deixa o elenco ficar pequeno demais', () => {
    const w = newCareer(21);
    const me = w.clubs[w.humanClubId!];
    me.squad = me.squad.slice(0, HUMAN_MIN_SQUAD);
    expect(sellBlock(w, w.players[me.squad[5]])).toMatch(/pelo menos/);
  });
});
