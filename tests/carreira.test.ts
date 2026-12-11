// Marco 3: treino, mercado, IA da CPU, virada de temporada e várias temporadas seguidas.
import { describe, expect, it } from 'vitest';
import { loadRawData } from '../scripts/node-data';
import { createRng } from '../src/sim/rng';
import { createWorld } from '../src/sim/data/build';
import { ovr } from '../src/sim/player/ratings';
import { applyTrainingGain, seasonGainCap, trainingChance } from '../src/sim/player/training';
import { evaluateOffer, executeTransfer, askingPrice, TRANSFER_TAX } from '../src/sim/market/market';
import { advanceDay, isSeasonOver } from '../src/sim/world';
import { startNextSeason } from '../src/sim/season/endOfSeason';
import type { World } from '../src/sim/types';

const raw = loadRawData();

function playSeason(w: World) {
  let transfers = 0;
  while (!isSeasonOver(w)) transfers += advanceDay(w).ai.transfers;
  return transfers;
}

function checkIntegrity(w: World) {
  const seen = new Set<number>();
  for (const c of Object.values(w.clubs)) {
    expect(c.squad.length).toBeGreaterThanOrEqual(18);
    expect(c.squad.length).toBeLessThanOrEqual(32);
    expect(Number.isFinite(c.cash)).toBe(true);
    const shirts = new Set<number>();
    for (const id of c.squad) {
      const p = w.players[id];
      expect(p, `jogador ${id} de ${c.name}`).toBeDefined();
      expect(p.clubId).toBe(c.id);
      expect(seen.has(id)).toBe(false);
      seen.add(id);
      shirts.add(p.shirt);
      expect(ovr(p)).toBeLessThanOrEqual(w.potMax);
    }
    expect(shirts.size).toBe(c.squad.length);
    for (const id of c.lineup) expect(c.squad).toContain(id);
    expect(c.squad.some((id) => w.players[id].pos === 'GL')).toBe(true);
  }
}

describe('treino', () => {
  const w = createWorld(raw, { seed: 1 });
  const club = Object.values(w.clubs)[0];
  it('jovem com margem evolui mais que veterano; quem chegou ao potencial não evolui', () => {
    const young = { ...w.players[club.squad[0]], age: 19, pos: 'AT' as const, ata: 70, potential: 85, seasonGain: 0, morale: 70 };
    const old = { ...young, age: 32 };
    const capped = { ...young, ata: 85 };
    expect(trainingChance(young, club, 'ATA')).toBeGreaterThan(trainingChance(old, club, 'ATA'));
    expect(trainingChance(capped, club, 'ATA')).toBe(0);
  });
  it('limite de evolução por temporada', () => {
    const p = { ...w.players[club.squad[0]], age: 20, pos: 'AT' as const, ata: 60, potential: 90, seasonGain: 0 };
    const rng = createRng(9);
    for (let i = 0; i < 50; i++) if (trainingChance(p, club, 'ATA') > 0) applyTrainingGain(p, rng);
    expect(p.seasonGain).toBe(seasonGainCap(20));
  });
});

describe('mercado', () => {
  it('transferência move jogador e dinheiro (com 10% de comissão)', () => {
    const w = createWorld(raw, { seed: 2 });
    const [a, b] = Object.values(w.clubs);
    const p = w.players[a.squad[a.squad.length - 1]];
    const cashA = a.cash, cashB = b.cash;
    executeTransfer(w, p, b, 10, { date: '2026-09-01' });
    expect(p.clubId).toBe(b.id);
    expect(a.squad).not.toContain(p.id);
    expect(b.squad).toContain(p.id);
    expect(a.cash).toBeCloseTo(cashA + 10, 1);
    expect(b.cash).toBeCloseTo(cashB - 10 * (1 + TRANSFER_TAX), 1);
    expect(w.market.history.at(-1)?.playerId).toBe(p.id);
  });
  it('CPU aceita o preço pedido, contrapropõe perto dele e recusa oferta baixa', () => {
    const w = createWorld(raw, { seed: 3 });
    const club = Object.values(w.clubs)[5];
    const p = club.squad.map((id) => w.players[id]).sort((x, y) => ovr(x) - ovr(y))[0];
    const ask = askingPrice(w, club, p);
    expect(evaluateOffer(w, club, p, ask).kind).toBe('aceita');
    expect(evaluateOffer(w, club, p, ask * 0.85).kind).toBe('contraproposta');
    expect(evaluateOffer(w, club, p, ask * 0.3).kind).toBe('recusada');
  });
});

describe('carreira', () => {
  it('CPU negocia durante a temporada e a virada mantém o mundo íntegro', () => {
    const w = createWorld(raw, { seed: 4 });
    const transfers = playSeason(w);
    expect(transfers).toBeGreaterThan(100);
    const champs = startNextSeason(w);
    expect(champs.retired.length).toBeGreaterThan(20);
    expect(w.season).toBe(2027);
    expect(w.day).toBe(0);
    expect(w.archive).toHaveLength(1);
    checkIntegrity(w);
    for (const p of Object.values(w.players)) expect(p.seasonGain).toBe(0);
  }, 60000);

  it('5 temporadas seguidas sem quebrar, com talentos e caixa sob controle', () => {
    const w = createWorld(raw, { seed: 2026 });
    const start85 = w.talentTarget.over85;
    for (let s = 0; s < 5; s++) {
      playSeason(w);
      startNextSeason(w);
      checkIntegrity(w);
    }
    const all = Object.values(w.players);
    const over85 = all.filter((p) => ovr(p) >= 85).length;
    expect(over85).toBeGreaterThan(start85 * 0.5);
    expect(over85).toBeLessThan(start85 * 4);
    const cash = Object.values(w.clubs).map((c) => c.cash);
    expect(Math.max(...cash)).toBeLessThan(1500);
    expect(w.archive).toHaveLength(5);
    // o mundo ainda serializa
    expect(JSON.parse(JSON.stringify(w)).season).toBe(w.season);
  }, 120000);
});
