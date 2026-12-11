// Modelos de dados da simulação. Tudo aqui é JSON puro (sem classes/Map),
// para salvar no IndexedDB, exportar em .json e enviar para o Web Worker.

import type { RngState } from './rng';

export type Pos = 'GL' | 'ZC' | 'ZD' | 'ZE' | 'VOL' | 'MC' | 'MEI' | 'PD' | 'PE' | 'AT';
export type Sector = 'GOL' | 'DEF' | 'MEI' | 'ATA';
export type Attr = 'ata' | 'def' | 'med';

export type FormationId =
  | '4-4-2' | '4-3-3' | '4-3-3-A' | '4-2-3-1' | '4-5-1'
  | '3-5-2' | '3-4-3' | '5-3-2' | '5-4-1' | '4-2-4';

export type Style = 'ofensivo' | 'equilibrado' | 'defensivo' | 'contra-ataque';

export interface Tactics {
  formation: FormationId;
  style: Style;
  /** 1 = baixa, 2 = normal, 3 = alta */
  pressing: 1 | 2 | 3;
  /** 1 = recuada, 2 = normal, 3 = adiantada */
  line: 1 | 2 | 3;
  penaltyTaker?: number;
  freeKickTaker?: number;
  captain?: number;
}

export interface SeasonStats {
  apps: number;
  starts: number;
  goals: number;
  assists: number;
  /** soma das notas (média = ratingSum / apps) */
  ratingSum: number;
  yellows: number;
  reds: number;
  cleanSheets: number;
  saves: number;
  tackles: number;
  motm: number;
  minutes: number;
}

export interface SeasonSummary {
  season: number;
  clubId: string;
  ovr: number;
  apps: number;
  goals: number;
  assists: number;
  avgRating: number;
}

export interface Player {
  id: number;
  name: string;
  age: number;
  nationality: string;
  pos: Pos;
  ata: number;
  def: number;
  med: number;
  /** teto oculto de overall (na posição principal) */
  potential: number;
  /** condição física 0..100 */
  fitness: number;
  /** moral 0..100 */
  morale: number;
  /** últimas notas (mais recente por último), no máximo 5 */
  form: number[];
  injury: { days: number; kind: string } | null;
  /** jogos de suspensão restantes */
  suspension: number;
  /** amarelos acumulados (por competição) */
  yellowAcc: Record<string, number>;
  clubId: string | null;
  shirt: number;
  contractUntil: number;
  /** salário anual (M) */
  wage: number;
  /** valor de mercado (M) — recalculado, nunca flutua com o mercado */
  value: number;
  /** jogador da planilha (true) ou gerado (false) */
  real: boolean;
  injuryProne: number;
  stats: SeasonStats;
  history: SeasonSummary[];
}

export interface CrestSpec {
  shape: 'escudo' | 'redondo' | 'classico';
  pattern: 'liso' | 'listras-v' | 'listras-h' | 'metade' | 'diagonal' | 'faixa' | 'faixa-h' | 'faixa-v' | 'cruz';
  colors: [string, string];
  initials: string;
  image?: string;
}

export interface Club {
  id: string;
  name: string;
  short: string;
  country: string;
  /** liga nacional jogável, ou null para clubes de apoio (continentais) */
  leagueId: string | null;
  /** grupo de origem (id da liga ou do grupo de apoio) */
  group: string;
  reputation: number;
  crest: CrestSpec;
  stadium: { name: string; capacity: number; level: number; ticketPrice: number };
  managerId: string;
  squad: number[];
  tactics: Tactics;
  /** escalação: ids dos 11 titulares na ordem dos slots da formação */
  lineup: number[];
  bench: number[];
  cash: number;
  trainingLevel: number;
}

export type Personality = 'formador' | 'gastador' | 'defensivo' | 'ofensivo' | 'equilibrado';

export interface Manager {
  id: string;
  name: string;
  nationality: string;
  avatarSeed: number;
  personality: Personality;
  /** dureza em negociações 0..1 */
  toughness: number;
  human: boolean;
  clubId: string | null;
}

export interface Fixture {
  id: string;
  comp: string;
  /** rodada / fase (texto curto) */
  round: number;
  stage?: string;
  day: number;
  home: string;
  away: string;
  /** precisa de vencedor (mata-mata) */
  ko?: boolean;
  hg?: number;
  ag?: number;
  /** pênaltis, se houve */
  hp?: number;
  ap?: number;
  played: boolean;
}

export type TiebreakKey = 'pts' | 'v' | 'sg' | 'gp' | 'cd';

export interface StandingRow {
  club: string;
  p: number; w: number; d: number; l: number;
  gf: number; ga: number; pts: number;
  form: ('V' | 'E' | 'D')[];
}

export interface Competition {
  id: string;
  name: string;
  kind: 'league' | 'cup' | 'groups' | 'swiss';
  season: number;
  clubs: string[];
  tiebreak: TiebreakKey[];
  table: StandingRow[];
  fixtureIds: string[];
  /** artilharia e assistências: playerId → número */
  scorers: Record<number, number>;
  assists: Record<number, number>;
  champion?: string;
}

export interface GameDay {
  index: number;
  /** ISO yyyy-mm-dd */
  date: string;
  fixtureIds: string[];
}

export interface NewsItem {
  day: number;
  kind: 'resultado' | 'transferencia' | 'lesao' | 'premio' | 'diretoria' | 'geral';
  text: string;
  clubIds?: string[];
}

export interface SimSettings {
  trainingPerDay: 1 | 2 | 3;
  scoutDays: number;
  noWait: boolean;
  injuries: boolean;
  marketAlwaysOpen: boolean;
  difficulty: 1 | 2 | 3;
}

export interface World {
  schemaVersion: number;
  seed: number;
  rng: RngState;
  season: number;
  /** índice do próximo dia de jogo a ser jogado */
  day: number;
  calendar: GameDay[];
  nextPlayerId: number;
  players: Record<number, Player>;
  clubs: Record<string, Club>;
  managers: Record<string, Manager>;
  competitions: Record<string, Competition>;
  fixtures: Record<string, Fixture>;
  leagues: LeagueInfo[];
  news: NewsItem[];
  humanClubId: string | null;
  settings: SimSettings;
}

export interface LeagueInfo {
  id: string;
  name: string;
  country: string;
  tiebreak: TiebreakKey[];
  tv: number;
  tier: number;
  clubIds: string[];
}
