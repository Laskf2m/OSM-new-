// Cria um mundo novo a partir dos arquivos de /data.

import { createRng, hashString } from '../rng';
import type { Rng } from '../rng';
import type { Club, CrestSpec, LeagueInfo, Manager, Pos, TiebreakKey, World } from '../types';
import { parseElencosCsv, type RawClubMeta, type RawData, type RawLeague } from './raw';
import {
  assignShirts, fillerAge, makePlayer, randomName, rollPersonality, SQUAD_TEMPLATE,
  type CountryInfo, type NamePools,
} from './generate';
import { applyCurve, ovr } from '../player/ratings';
import { POSITIONS } from '../team/formations';
import { bestFormation } from '../team/lineup';
import { setupSeason } from '../season/setup';

export const SCHEMA_VERSION = 1;
export const FIRST_SEASON = 2026;

export function slug(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

const strip = <T>(rec: Record<string, T | string>): Record<string, T> => {
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(rec)) if (!k.startsWith('_') && typeof v !== 'string') out[k] = v;
  return out;
};

export interface CreateWorldOptions {
  seed: number;
  humanClubId?: string | null;
}

export function createWorld(raw: RawData, opts: CreateWorldOptions): World {
  const rng = createRng(opts.seed);
  const season = FIRST_SEASON;
  const metas = strip<RawClubMeta>(raw.clubes);
  const countries = strip<{ iso: string; nomes: string }>(raw.paises) as CountryInfo;
  const pools = strip<{ nomes: string[]; sobrenomes: string[] }>(raw.nomes) as NamePools;
  const curve = raw.escala.pontos;
  const potMax = raw.escala.potencialMaximo;
  const rows = parseElencosCsv(raw.elencosCsv);

  const leagueBySheet = new Map<string, { def: RawLeague; support: boolean }>();
  for (const l of raw.ligas.ligas) leagueBySheet.set(l.nomeNaPlanilha, { def: l, support: false });
  for (const l of raw.ligas.apoio) leagueBySheet.set(l.nomeNaPlanilha, { def: l, support: true });

  const world: World = {
    schemaVersion: SCHEMA_VERSION,
    seed: opts.seed,
    rng: [0, 0, 0, 0],
    season,
    day: 0,
    calendar: [],
    nextPlayerId: 1,
    players: {},
    clubs: {},
    managers: {},
    competitions: {},
    fixtures: {},
    leagues: raw.ligas.ligas.map<LeagueInfo>((l) => ({
      id: l.id, name: l.nome, country: l.pais ?? '', tiebreak: (l.desempate ?? ['pts', 'sg', 'gp']) as TiebreakKey[],
      tv: l.tv, tier: l.nivel, clubIds: [],
    })),
    news: [],
    humanClubId: opts.humanClubId ?? null,
    settings: { trainingPerDay: 1, scoutDays: 1, noWait: false, injuries: true, marketAlwaysOpen: true, difficulty: 2 },
  };

  // --- clubes e jogadores da planilha
  const byTeam = new Map<string, typeof rows>();
  for (const r of rows) {
    if (!byTeam.has(r.time)) byTeam.set(r.time, []);
    byTeam.get(r.time)!.push(r);
  }

  for (const [teamName, teamRows] of byTeam) {
    const sheetLeague = teamRows[0].liga;
    const lg = leagueBySheet.get(sheetLeague);
    if (!lg) throw new Error(`Liga "${sheetLeague}" (time ${teamName}) não está em data/ligas.json`);
    const meta = metas[teamName];
    if (!meta) throw new Error(`Clube "${teamName}" não está em data/clubes.json`);
    const country = meta.pais ?? lg.def.pais ?? 'Brasil';
    const id = `${lg.def.id.toLowerCase()}-${slug(teamName.replace(/\s*\([A-Z]{3}\)$/, ''))}`;
    const displayName = teamName.replace(/\s*\([A-Z]{3}\)$/, '');
    const crest: CrestSpec = {
      shape: (['escudo', 'redondo', 'classico'] as const)[hashString(teamName) % 3],
      pattern: meta.padrao as CrestSpec['pattern'],
      colors: meta.cores,
      initials: meta.sigla,
      image: meta.imagemEscudo,
    };
    const club: Club = {
      id, name: displayName, short: meta.sigla, country,
      leagueId: lg.support ? null : lg.def.id, group: lg.def.id,
      reputation: meta.rep, crest,
      stadium: { name: meta.estadio, capacity: meta.cap * 1000, level: 0, ticketPrice: 0 },
      managerId: '', squad: [], tactics: { formation: '4-3-3', style: 'equilibrado', pressing: 2, line: 2 },
      lineup: [], bench: [], cash: 0, trainingLevel: 0,
    };
    world.clubs[id] = club;
    if (!lg.support) world.leagues.find((l) => l.id === lg.def.id)!.clubIds.push(id);

    for (const r of teamRows) {
      const pos = (POSITIONS.includes(r.pos as Pos) ? r.pos : normalizePos(r.pos)) as Pos;
      const attrs = {
        ata: Math.round(applyCurve(curve, r.ata)),
        def: Math.round(applyCurve(curve, r.def)),
        med: Math.round(applyCurve(curve, r.med)),
      };
      const nat = countries[r.nacionalidade] ? r.nacionalidade : country;
      const main = attrs[pos === 'GL' || pos === 'ZC' || pos === 'ZD' || pos === 'ZE' ? 'def' : pos === 'PD' || pos === 'PE' || pos === 'AT' ? 'ata' : 'med'];
      const p = makePlayer(rng, { id: world.nextPlayerId++, pos, main, age: r.idade, nationality: nat, clubId: id, season, potMax }, r.nome, attrs, true);
      world.players[p.id] = p;
      club.squad.push(p.id);
    }
    club.cash = initialCash(club, lg.def.tv);
  }

  // --- completa elencos com jogadores gerados
  for (const club of Object.values(world.clubs)) {
    fillSquad(world, club, rng, pools, countries, potMax);
    const squad = club.squad.map((id) => world.players[id]);
    assignShirts(squad, ovr);
  }

  // --- managers
  for (const club of Object.values(world.clubs)) {
    const m = makeManager(rng, club, pools, countries);
    world.managers[m.id] = m;
    club.managerId = m.id;
  }

  // --- táticas iniciais e escalação
  for (const club of Object.values(world.clubs)) {
    const squad = club.squad.map((id) => world.players[id]);
    const r = bestFormation(squad);
    club.tactics.formation = r.formation;
    club.lineup = r.lineup;
    club.bench = r.bench;
    const mgr = world.managers[club.managerId];
    if (mgr.personality === 'ofensivo') club.tactics.style = 'ofensivo';
    if (mgr.personality === 'defensivo') club.tactics.style = rng.chance(0.5) ? 'defensivo' : 'contra-ataque';
  }

  setupSeason(world, rng);
  world.rng = rng.state();
  return world;
}

function normalizePos(p: string): Pos {
  const map: Record<string, Pos> = { LD: 'ZD', LE: 'ZE', GOL: 'GL', CA: 'AT', SA: 'AT', ME: 'PE', MD: 'PD', CM: 'MC', DM: 'VOL', AM: 'MEI' };
  return map[p] ?? 'MC';
}

/** caixa inicial (M) conforme a TV da liga e a reputação */
export function initialCash(club: Club, tv: number): number {
  const r = club.reputation / 100;
  return Math.round(tv * (0.15 + Math.pow(r, 4) * 1.1) * 10) / 10;
}

function clubLevel(world: World, club: Club): number {
  const ovrs = club.squad.map((id) => ovr(world.players[id])).sort((a, b) => b - a);
  const top = ovrs.slice(0, 14);
  const repLevel = 52 + club.reputation * 0.3;
  if (top.length === 0) return repLevel;
  const avg = top.reduce((a, b) => a + b, 0) / top.length;
  const w = Math.min(1, top.length / 12);
  return avg * w + repLevel * (1 - w);
}

function fillSquad(world: World, club: Club, rng: Rng, pools: NamePools, countries: CountryInfo, potMax: number): void {
  const level = clubLevel(world, club);
  const count: Record<Pos, number> = { GL: 0, ZC: 0, ZD: 0, ZE: 0, VOL: 0, MC: 0, MEI: 0, PD: 0, PE: 0, AT: 0 };
  for (const id of club.squad) count[world.players[id].pos]++;
  const missing: Pos[] = [];
  for (const pos of POSITIONS) for (let i = count[pos]; i < SQUAD_TEMPLATE[pos]; i++) missing.push(pos);
  const extra: Pos[] = ['MC', 'ZC', 'AT', 'PD', 'PE', 'VOL', 'ZD', 'ZE', 'MEI'];
  let k = 0;
  while (club.squad.length + missing.length < 24) missing.push(extra[k++ % extra.length]);
  const deficit = missing.length / 24;
  const nameGroup = (nat: string) => countries[nat]?.nomes ?? 'en';
  for (const pos of missing) {
    const age = fillerAge(rng);
    let mean = level - 5 + 3 * deficit;
    if (age <= 19) mean -= 6;
    if (pos === 'GL' && count.GL >= 1) mean -= 3;
    count[pos]++;
    const main = Math.round(Math.max(50, Math.min(level + 2, rng.normal(mean, 3))));
    const nat = rng.chance(0.75) ? club.country : pickForeignNationality(world, club, rng);
    const p = makePlayer(rng, { id: world.nextPlayerId++, pos, main, age, nationality: nat, clubId: club.id, season: world.season, potMax }, randomName(rng, pools, nameGroup(nat)));
    world.players[p.id] = p;
    club.squad.push(p.id);
  }
}

function pickForeignNationality(world: World, club: Club, rng: Rng): string {
  const nats = club.squad.map((id) => world.players[id].nationality).filter((n) => n !== club.country);
  if (nats.length > 0) return rng.pick(nats);
  return club.country;
}

function makeManager(rng: Rng, club: Club, pools: NamePools, countries: CountryInfo): Manager {
  const nat = rng.chance(0.7) ? club.country : rng.pick(Object.keys(countries));
  const group = countries[nat]?.nomes ?? 'en';
  return {
    id: `m-${club.id}`,
    name: randomName(rng, pools, group),
    nationality: nat,
    avatarSeed: rng.int(1, 2 ** 31 - 1),
    personality: rollPersonality(rng, club.reputation),
    toughness: Math.round(rng.range(0.2, 0.9) * 100) / 100,
    human: false,
    clubId: club.id,
  };
}

