// Copas nacionais, Champions (fase de liga suíça), Libertadores (grupos), Sul-Americana e Mundial.
// As fases são criadas no começo da temporada com datas reservadas; cada fase é sorteada quando a
// anterior termina (dentro do advanceDay, então ao vivo e instantâneo continuam iguais).

import type { Rng } from '../rng';
import type {
  Club, CompFormat, Competition, Fixture, Qualification, Stage, StageKind, SupportGroup, Tie, World,
} from '../types';
import { emptyRow, roundRobin, sortTable } from './league';
import { drawGroups, groupAsCompetition, koStageName, randomPairs, swissSchedule, tieWinner } from './format';
import { PRIZES, payPrize } from './prizes';
import { clubLevel } from '../team/level';
import { seasonMidweeks } from '../calendar/season';
import { ensureCareer } from '../career/progress';

/** quartas-feiras (índices de seasonMidweeks) reservadas para cada competição */
export const SLOTS = {
  ucl: { liga: [4, 6, 9, 11, 13, 15, 19, 21], playoff: [24, 25], r16: [28, 29], qf: [32, 33], sf: [36, 37], final: [40] },
  lib: { grupos: [4, 6, 8, 10, 12, 14], r16: [20, 21], qf: [26, 27], sf: [32, 33], final: [40] },
  sula: { r16: [22, 23], qf: [28, 29], sf: [34, 35], final: [39] },
  copaEuropa: [7, 14, 22, 30, 38],
  copaDaLiga: [1, 5, 10, 17, 26],
  copaBrasil: [2, 9, 16, 24, 30],
};

export const COMP_IDS = { ucl: 'UCL', lib: 'LIB', sula: 'SULA', mundial: 'MUNDIAL' };

const UCL_SIZE = 36;
const LIB_SIZE = 32;

export function strength(world: World, id: string): number {
  const c = world.clubs[id];
  return c ? clubLevel(world, c) + c.reputation * 0.05 : 0;
}

const byStrength = (world: World, ids: string[]) => [...ids].sort((a, b) => strength(world, b) - strength(world, a));

export function supportGroupsOf(world: World): SupportGroup[] {
  if (world.supportGroups) return world.supportGroups;
  const map = new Map<string, SupportGroup>();
  for (const c of Object.values(world.clubs)) {
    if (c.leagueId) continue;
    if (!map.has(c.group)) map.set(c.group, { id: c.group, name: c.group, libertadores: c.group === 'CONMEBOL', clubIds: [] });
    map.get(c.group)!.clubIds.push(c.id);
  }
  return [...map.values()];
}

// ---------- vagas ----------

function buildQualification(world: World, rank: (leagueId: string) => string[], cupChampion: (leagueId: string) => string | undefined): Qualification {
  const ucl: string[] = [];
  const lib: string[] = [];
  const sula: string[] = [];
  const europe: string[] = [];
  for (const lg of world.leagues) {
    const r = rank(lg.id);
    if (lg.uclSlots) { ucl.push(...r.slice(0, lg.uclSlots)); europe.push(...r); }
    if (lg.libSlots) {
      const champ = cupChampion(lg.id);
      const mine: string[] = champ && r.includes(champ) ? [champ] : [];
      for (const id of r) if (mine.length < lg.libSlots && !mine.includes(id)) mine.push(id);
      lib.push(...mine);
      sula.push(...r.filter((id) => !mine.includes(id)).slice(0, lg.sulaSlots ?? 0));
    }
  }
  // completa (ou corta) a Champions para 36
  for (const id of byStrength(world, europe)) if (ucl.length < UCL_SIZE && !ucl.includes(id)) ucl.push(id);
  return { ucl: ucl.slice(0, UCL_SIZE), lib, sula };
}

/** 1ª temporada: vagas pela força dos elencos */
export function initialQualification(world: World): Qualification {
  const leagueClubs = (id: string) => world.leagues.find((l) => l.id === id)!.clubIds;
  return buildQualification(world, (id) => byStrength(world, leagueClubs(id)), () => undefined);
}

/** fim de temporada: vagas pela tabela final e pelo campeão da copa */
export function computeQualification(world: World): Qualification {
  return buildQualification(
    world,
    (id) => {
      const comp = world.competitions[id];
      return comp ? sortTable(comp, world.fixtures).map((r) => r.club) : byStrength(world, world.leagues.find((l) => l.id === id)!.clubIds);
    },
    (id) => world.competitions[`COPA-${id}`]?.champion,
  );
}

// ---------- criação ----------

type StageDef = { key: string; name: string; kind: StageKind; legs: 1 | 2; dates: string[]; neutral?: boolean };

function newComp(id: string, name: string, format: CompFormat, scope: Competition['scope'], season: number, clubs: string[], stages: StageDef[], country?: string): Competition {
  return {
    id, name, kind: format === 'ucl' ? 'swiss' : format === 'lib' ? 'groups' : 'cup', season, clubs: [...clubs],
    tiebreak: ['pts', 'sg', 'gp'], table: [], fixtureIds: [], scorers: {}, assists: {},
    scope, country, format, ties: [], groups: [],
    stages: stages.map((s) => ({ ...s, days: [], drawn: false, done: false })),
  };
}

function copaStages(n: number, dates: string[], final: 'neutral' | 'home'): StageDef[] {
  let p = 1;
  while (p * 2 <= n) p *= 2;
  const sizes: number[] = [];
  if (n > p) sizes.push(n);
  for (let s = p; s >= 2; s /= 2) sizes.push(s);
  // usa as últimas datas (a final fica sempre na última)
  const ds = dates.slice(Math.max(0, dates.length - sizes.length));
  while (ds.length < sizes.length) ds.unshift(dates[0]);
  return sizes.map((size, i) => ({
    key: i === 0 && n > p ? 'pre' : `r${size}`,
    name: i === 0 && n > p ? 'Fase preliminar' : koStageName(size),
    kind: 'mata' as const, legs: 1 as const, dates: [ds[i]],
    neutral: size === 2 && final === 'neutral',
  }));
}

/** cria copas e continentais da temporada (sem jogos; as datas entram no calendário) */
export function createCups(world: World): Competition[] {
  const season = world.season;
  const mid = seasonMidweeks(season);
  const md = (i: number) => mid[Math.min(i, mid.length - 1)];
  const mds = (xs: number[]) => xs.map(md);
  const q = world.qualification ?? initialQualification(world);
  world.qualification = q;
  const out: Competition[] = [];

  for (const lg of world.leagues) {
    const europe = !!lg.uclSlots;
    if (lg.cup) {
      out.push(newComp(`COPA-${lg.id}`, lg.cup, 'copa', 'nacional', season, lg.clubIds,
        copaStages(lg.clubIds.length, mds(europe ? SLOTS.copaEuropa : SLOTS.copaBrasil), 'neutral'), lg.country));
    }
    if (lg.leagueCup) {
      out.push(newComp(`CLIGA-${lg.id}`, lg.leagueCup, 'copa', 'nacional', season, lg.clubIds,
        copaStages(lg.clubIds.length, mds(SLOTS.copaDaLiga), 'neutral'), lg.country));
    }
  }

  if (q.ucl.length >= 8) {
    const s = SLOTS.ucl;
    out.push(newComp(COMP_IDS.ucl, 'Champions League', 'ucl', 'continental', season, q.ucl, [
      { key: 'liga', name: 'Fase de liga', kind: 'liga', legs: 1, dates: mds(s.liga) },
      { key: 'po', name: 'Playoffs', kind: 'mata', legs: 2, dates: mds(s.playoff) },
      { key: 'r16', name: 'Oitavas de final', kind: 'mata', legs: 2, dates: mds(s.r16) },
      { key: 'qf', name: 'Quartas de final', kind: 'mata', legs: 2, dates: mds(s.qf) },
      { key: 'sf', name: 'Semifinal', kind: 'mata', legs: 2, dates: mds(s.sf) },
      { key: 'final', name: 'Final', kind: 'mata', legs: 1, dates: mds(s.final), neutral: true },
    ]));
  }

  const libSupport = supportGroupsOf(world).filter((g) => g.libertadores).flatMap((g) => g.clubIds).filter((id) => world.clubs[id]);
  let libClubs = [...q.lib, ...byStrength(world, libSupport)].slice(0, LIB_SIZE);
  libClubs = libClubs.slice(0, libClubs.length - (libClubs.length % 4));
  if (libClubs.length >= 16) {
    const s = SLOTS.lib;
    out.push(newComp(COMP_IDS.lib, 'Copa Libertadores', 'lib', 'continental', season, libClubs, [
      { key: 'grupos', name: 'Fase de grupos', kind: 'grupos', legs: 1, dates: mds(s.grupos) },
      { key: 'r16', name: 'Oitavas de final', kind: 'mata', legs: 2, dates: mds(s.r16) },
      { key: 'qf', name: 'Quartas de final', kind: 'mata', legs: 2, dates: mds(s.qf) },
      { key: 'sf', name: 'Semifinal', kind: 'mata', legs: 2, dates: mds(s.sf) },
      { key: 'final', name: 'Final', kind: 'mata', legs: 1, dates: mds(s.final), neutral: true },
    ]));
    const t = SLOTS.sula;
    out.push(newComp(COMP_IDS.sula, 'Copa Sul-Americana', 'sula', 'continental', season, q.sula, [
      { key: 'r16', name: 'Oitavas de final', kind: 'mata', legs: 2, dates: mds(t.r16) },
      { key: 'qf', name: 'Quartas de final', kind: 'mata', legs: 2, dates: mds(t.qf) },
      { key: 'sf', name: 'Semifinal', kind: 'mata', legs: 2, dates: mds(t.sf) },
      { key: 'final', name: 'Final', kind: 'mata', legs: 1, dates: mds(t.final), neutral: true },
    ]));
  }

  const y = season + 1;
  out.push(newComp(COMP_IDS.mundial, 'Mundial de Clubes', 'mundial', 'mundial', season, [], [
    { key: 'qf', name: 'Quartas de final', kind: 'mata', legs: 1, dates: [`${y}-06-05`], neutral: true },
    { key: 'sf', name: 'Semifinal', kind: 'mata', legs: 1, dates: [`${y}-06-09`], neutral: true },
    { key: 'final', name: 'Final', kind: 'mata', legs: 1, dates: [`${y}-06-13`], neutral: true },
  ]));

  for (const c of out) world.competitions[c.id] = c;
  return out;
}

// ---------- jogos e sorteios ----------

function addFixture(world: World, comp: Competition, si: number, day: number, home: string, away: string, extra: Partial<Fixture>): Fixture {
  const id = `${comp.id}-${world.season}-${comp.stages![si].key}-${comp.fixtureIds.length + 1}`;
  const f: Fixture = { id, comp: comp.id, round: 1, day, home, away, played: false, stage: si, ...extra };
  world.fixtures[id] = f;
  comp.fixtureIds.push(id);
  world.calendar[day].fixtureIds.push(id);
  return f;
}

/** dias da fase; se algum já passou (não deveria), usa os próximos dias do calendário */
function stageDays(world: World, st: Stage, minDay: number): number[] {
  if (st.days.every((d) => d > minDay)) return st.days;
  const out: number[] = [];
  for (let d = minDay + 1; d < world.calendar.length && out.length < st.days.length; d++) out.push(d);
  while (out.length < st.days.length) out.push(world.calendar.length - 1);
  st.days = out;
  return out;
}

function drawKo(world: World, comp: Competition, si: number, pairs: [string, string][], minDay: number): void {
  const st = comp.stages![si];
  const days = stageDays(world, st, minDay);
  for (const [a, b] of pairs) {
    const tie: Tie = { stage: si, a, b, fixtureIds: [] };
    const ti = comp.ties!.push(tie) - 1;
    if (st.legs === 1) {
      tie.fixtureIds.push(addFixture(world, comp, si, days[0], a, b, { ko: true, neutral: st.neutral, tie: ti }).id);
    } else {
      tie.fixtureIds.push(addFixture(world, comp, si, days[0], b, a, { ko: false, leg: 1, tie: ti, round: 1 }).id);
      tie.fixtureIds.push(addFixture(world, comp, si, days[1], a, b, { ko: true, leg: 2, tie: ti, round: 2 }).id);
    }
  }
  st.drawn = true;
}

function drawLiga(world: World, comp: Competition, si: number, clubs: string[], rng: Rng, minDay: number): void {
  const st = comp.stages![si];
  const days = stageDays(world, st, minDay);
  const ranked = byStrength(world, clubs);
  const potSize = Math.ceil(ranked.length / 4);
  const pot = new Map(ranked.map((id, i) => [id, Math.min(3, Math.floor(i / potSize))]));
  const rounds = swissSchedule(ranked, (id) => world.clubs[id].country, (id) => pot.get(id)!, rng, days.length);
  comp.table = clubs.map(emptyRow);
  rounds.forEach((pairs, r) => {
    for (const [h, a] of pairs) addFixture(world, comp, si, days[r], h, a, { round: r + 1 });
  });
  st.drawn = true;
}

function drawGrupos(world: World, comp: Competition, si: number, clubs: string[], rng: Rng, minDay: number): void {
  const st = comp.stages![si];
  const days = stageDays(world, st, minDay);
  const ranked = byStrength(world, clubs);
  const countries = new Set(ranked.map((id) => world.clubs[id].country));
  const groups = drawGroups(ranked, Math.floor(ranked.length / 4), (id) => world.clubs[id].country, countries, rng);
  comp.groups = groups.map((g, i) => ({ name: `Grupo ${String.fromCharCode(65 + i)}`, clubs: g, table: g.map(emptyRow) }));
  comp.tiebreak = ['pts', 'sg', 'gp', 'cd'];
  groups.forEach((g, gi) => {
    roundRobin(g, rng, true).forEach((pairs, r) => {
      for (const [h, a] of pairs) addFixture(world, comp, si, days[Math.min(r, days.length - 1)], h, a, { group: gi, round: r + 1 });
    });
  });
  st.drawn = true;
}

function stageFixtures(world: World, comp: Competition, si: number): Fixture[] {
  return comp.fixtureIds.map((id) => world.fixtures[id]).filter((f) => f.stage === si);
}

function winnersOf(world: World, comp: Competition, si: number): string[] {
  return comp.ties!.filter((t) => t.stage === si).map((t) => t.winner ?? tieWinner(t, world.fixtures)!).filter(Boolean);
}

function loserOf(t: Tie): string | undefined {
  return t.winner ? (t.winner === t.a ? t.b : t.a) : undefined;
}

/** classificação da fase de liga (UCL) ou ordem de grupos (LIB), para escolher cabeças de chave */
function seedOrder(world: World, comp: Competition): Map<string, number> {
  const order = new Map<string, number>();
  if (comp.format === 'ucl') {
    sortTable(comp, world.fixtures).forEach((r, i) => order.set(r.club, i));
  } else if (comp.format === 'lib' && comp.groups?.length) {
    const tables = comp.groups.map((_, gi) => sortTable(groupAsCompetition(comp, gi, world.fixtures), world.fixtures));
    const firsts = tables.map((t) => t[0]).filter(Boolean).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga));
    const seconds = tables.map((t) => t[1]).filter(Boolean).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga));
    [...firsts, ...seconds].forEach((r, i) => order.set(r.club, i));
  }
  return order;
}

function finished(world: World, id: string): Competition | null | 'pending' {
  const c = world.competitions[id];
  if (!c) return null;
  return c.champion ? c : 'pending';
}

/** quem entra na fase `si` (null = ainda não dá para sortear) */
function entrants(world: World, comp: Competition, si: number, rng: Rng): { list?: string[]; pairs?: [string, string][] } | null {
  const st = comp.stages![si];
  const prev = si > 0 ? comp.stages![si - 1] : null;
  const order = seedOrder(world, comp);
  const better = order.size ? (a: string, b: string) => (order.get(a) ?? 99) < (order.get(b) ?? 99) : undefined;
  switch (comp.format) {
    case 'copa': {
      if (si === 0) {
        if (st.key !== 'pre') return { pairs: randomPairs(comp.clubs, rng) };
        let p = 1;
        while (p * 2 <= comp.clubs.length) p *= 2;
        const weakest = byStrength(world, comp.clubs).slice(-(2 * (comp.clubs.length - p)));
        return { pairs: randomPairs(weakest, rng) };
      }
      let alive = winnersOf(world, comp, si - 1);
      if (prev?.key === 'pre') {
        const played = new Set(comp.ties!.filter((t) => t.stage === si - 1).flatMap((t) => [t.a, t.b]));
        alive = [...comp.clubs.filter((c) => !played.has(c)), ...alive];
      }
      return { pairs: randomPairs(alive, rng) };
    }
    case 'ucl': {
      if (si === 0) return { list: comp.clubs };
      const table = sortTable(comp, world.fixtures).map((r) => r.club);
      if (st.key === 'po') {
        const pairs: [string, string][] = [];
        for (let j = 0; j < 8; j++) pairs.push([table[8 + j], table[23 - j]]);
        return { pairs };
      }
      if (st.key === 'r16') {
        const po = comp.ties!.filter((t) => t.stage === si - 1);
        const pairs: [string, string][] = po.map((t, j) => [table[7 - j], t.winner!]);
        return { pairs };
      }
      return { pairs: randomPairs(winnersOf(world, comp, si - 1), rng, better) };
    }
    case 'lib': {
      if (si === 0) return { list: comp.clubs };
      if (st.key === 'r16') {
        const tables = comp.groups!.map((_, gi) => sortTable(groupAsCompetition(comp, gi, world.fixtures), world.fixtures));
        const G = tables.length;
        return { pairs: tables.map((t, g) => [t[0].club, tables[(g + 1) % G][1].club] as [string, string]) };
      }
      return { pairs: randomPairs(winnersOf(world, comp, si - 1), rng, better) };
    }
    case 'sula': {
      if (si === 0) {
        const lib = world.competitions[COMP_IDS.lib];
        if (lib && !lib.stages![0].done) return null;
        const thirds = lib?.groups?.map((_, gi) => sortTable(groupAsCompetition(lib, gi, world.fixtures), world.fixtures)[2]?.club).filter(Boolean) as string[] ?? [];
        comp.clubs = [...comp.clubs, ...thirds.filter((c) => !comp.clubs.includes(c))];
        const n = comp.clubs.length - (comp.clubs.length % 2);
        return { pairs: randomPairs(comp.clubs.slice(0, n), rng) };
      }
      return { pairs: randomPairs(winnersOf(world, comp, si - 1), rng) };
    }
    case 'mundial': {
      if (si === 0) {
        const ucl = finished(world, COMP_IDS.ucl), lib = finished(world, COMP_IDS.lib), sula = finished(world, COMP_IDS.sula);
        if (ucl === 'pending' || lib === 'pending' || sula === 'pending') return null;
        const picks: (string | undefined)[] = [ucl?.champion, ucl?.runnerUp, lib?.champion, lib?.runnerUp, sula?.champion];
        for (const g of supportGroupsOf(world)) if (!g.libertadores) picks.push(...g.clubIds);
        const semiLosers = (c: Competition | null) => c?.ties?.filter((t) => c.stages![t.stage].key === 'sf').map(loserOf) ?? [];
        picks.push(...semiLosers(ucl), ...semiLosers(lib));
        const champs = world.leagues.map((l) => world.competitions[l.id] ? sortTable(world.competitions[l.id], world.fixtures)[0]?.club : undefined);
        picks.push(...byStrength(world, champs.filter(Boolean) as string[]));
        const list: string[] = [];
        for (const id of picks) if (id && world.clubs[id] && !list.includes(id) && list.length < 8) list.push(id);
        comp.clubs = list;
        return { pairs: randomPairs(list, rng) };
      }
      return { pairs: randomPairs(winnersOf(world, comp, si - 1), rng) };
    }
  }
  return null;
}

function news(world: World, text: string, clubIds: string[], kind: 'geral' | 'premio' = 'geral'): void {
  world.news.push({ day: world.day, kind, text, clubIds });
}

const vs = (world: World, a: string, b: string) => `${world.clubs[a].name} x ${world.clubs[b].name}`;

function tryDraw(world: World, comp: Competition, si: number, rng: Rng, minDay: number): boolean {
  const e = entrants(world, comp, si, rng);
  if (!e) return false;
  const st = comp.stages![si];
  const fmt = comp.format!;
  const human = world.humanClubId;
  if (st.kind === 'liga') drawLiga(world, comp, si, e.list!, rng, minDay);
  else if (st.kind === 'grupos') drawGrupos(world, comp, si, e.list!, rng, minDay);
  else drawKo(world, comp, si, e.pairs!, minDay);
  const participants = e.list ?? e.pairs!.flat();
  if (si === 0) for (const id of participants) payPrize(world, world.clubs[id], fmt, PRIZES[fmt].entry);
  else {
    const reach = PRIZES[fmt].reach[participants.length] ?? 0;
    for (const id of participants) payPrize(world, world.clubs[id], fmt, reach);
  }
  if (human && participants.includes(human)) {
    if (e.pairs) {
      const p = e.pairs.find(([a, b]) => a === human || b === human)!;
      news(world, `Sorteio da ${comp.name} (${st.name}): ${vs(world, p[0], p[1])}.`, [human]);
    } else if (st.kind === 'grupos') {
      const g = comp.groups!.find((x) => x.clubs.includes(human))!;
      news(world, `${comp.name}: você está no ${g.name} com ${g.clubs.filter((c) => c !== human).map((c) => world.clubs[c].name).join(', ')}.`, [human]);
    } else {
      news(world, `${comp.name}: sorteio da ${st.name} feito. São ${stageFixtures(world, comp, si).filter((f) => f.home === human || f.away === human).length} jogos para você.`, [human]);
    }
  }
  return true;
}

function finishStage(world: World, comp: Competition, si: number): void {
  const st = comp.stages![si];
  const fmt = comp.format!;
  const human = world.humanClubId;
  if (st.kind === 'liga' || st.kind === 'grupos') {
    const rows = st.kind === 'liga' ? comp.table : comp.groups!.flatMap((g) => g.table);
    for (const r of rows) payPrize(world, world.clubs[r.club], fmt, r.w * PRIZES[fmt].win + r.d * PRIZES[fmt].draw);
    st.done = true;
    if (human && rows.some((r) => r.club === human)) {
      if (st.kind === 'liga') {
        const pos = sortTable(comp, world.fixtures).findIndex((r) => r.club === human) + 1;
        news(world, `${comp.name}: você terminou a fase de liga em ${pos}º${pos <= 8 ? ' e vai direto às oitavas!' : pos <= 24 ? ' e joga os playoffs.' : ' e está eliminado.'}`, [human]);
      } else {
        const gi = comp.groups!.findIndex((g) => g.clubs.includes(human));
        const pos = sortTable(groupAsCompetition(comp, gi, world.fixtures), world.fixtures).findIndex((r) => r.club === human) + 1;
        news(world, `${comp.name}: você terminou em ${pos}º no grupo${pos <= 2 ? ' e avançou às oitavas!' : pos === 3 ? ' e vai para a Sul-Americana.' : ' e está eliminado.'}`, [human]);
      }
    }
    return;
  }
  const ties = comp.ties!.filter((t) => t.stage === si);
  for (const t of ties) t.winner = tieWinner(t, world.fixtures) ?? t.a;
  st.done = true;
  if (human) {
    const mine = ties.find((t) => t.a === human || t.b === human);
    if (mine && mine.winner !== human) news(world, `Você foi eliminado da ${comp.name} (${st.name}) pelo ${world.clubs[mine.winner!].name}.`, [human]);
  }
  if (si === comp.stages!.length - 1 && ties.length === 1) {
    const t = ties[0];
    comp.champion = t.winner;
    comp.runnerUp = loserOf(t);
    const champ = world.clubs[t.winner!];
    payPrize(world, champ, fmt, PRIZES[fmt].champion);
    champ.reputation = Math.min(99, Math.round((champ.reputation + PRIZES[fmt].rep) * 10) / 10);
    for (const id of champ.squad) {
      const p = world.players[id];
      if (p) p.morale = Math.min(100, p.morale + 10);
    }
    news(world, `🏆 ${champ.name} é campeão da ${comp.name}!`, [champ.id, ...(comp.runnerUp ? [comp.runnerUp] : [])], 'premio');
    if (champ.id === human) {
      const career = ensureCareer(world);
      career.trophies = [...(career.trophies ?? []), { season: world.season, compId: comp.id, name: comp.name }];
      career.credits += fmt === 'copa' ? 3 : 5;
    }
  }
}

/** sorteia a 1ª fase de cada competição que já tem os participantes (início da temporada) */
export function drawOpening(world: World, rng: Rng): void {
  for (const comp of Object.values(world.competitions)) {
    if (comp.stages && !comp.stages[0].drawn) tryDraw(world, comp, 0, rng, -1);
  }
}

/** depois dos jogos do dia: encerra fases completas e sorteia as próximas */
export function progressCompetitions(world: World, rng: Rng): void {
  for (const comp of Object.values(world.competitions)) {
    if (!comp.stages || comp.champion) continue;
    for (let guard = 0; guard < comp.stages.length + 1; guard++) {
      const si = comp.stages.findIndex((s) => !s.done);
      if (si < 0) break;
      const st = comp.stages[si];
      if (!st.drawn) {
        if (!tryDraw(world, comp, si, rng, world.day)) break;
        continue;
      }
      if (stageFixtures(world, comp, si).some((f) => !f.played)) break;
      finishStage(world, comp, si);
    }
  }
}

/** rótulo curto do jogo: "Champions League · Fase de liga (3/8)", "FA Cup · Quartas de final (volta)" */
export function fixtureLabel(world: World, f: Fixture): string {
  const comp = world.competitions[f.comp];
  if (!comp) return '';
  if (!comp.stages || f.stage === undefined) return `${comp.name} · Rodada ${f.round}`;
  const st = comp.stages[f.stage];
  if (st.kind === 'liga') return `${comp.name} · ${st.name} (${f.round}/${st.days.length})`;
  if (st.kind === 'grupos') return `${comp.name} · ${comp.groups?.[f.group ?? 0]?.name ?? st.name} (${f.round}/6)`;
  return `${comp.name} · ${st.name}${f.leg ? (f.leg === 1 ? ' (ida)' : ' (volta)') : ''}`;
}

export function clubsOf(world: World, comp: Competition): Club[] {
  return comp.clubs.map((id) => world.clubs[id]).filter(Boolean);
}
