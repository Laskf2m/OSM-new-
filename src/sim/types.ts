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
  injury: { days: number; kind: string; treated?: boolean } | null;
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
  /** pontos ganhos com treino nesta temporada (há um limite por idade) */
  seasonGain: number;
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
  /** caixa (M) */
  cash: number;
  /** nível do centro de treino 0..5 */
  trainingLevel: number;
  /** reputação de referência (a reputação atual oscila em torno dela) */
  baseReputation: number;
  trainers: Trainer[];
  finance: ClubFinance;
  /** dia em que a IA revisou a formação pela última vez */
  lastTacticsReview: number;
}

export type TrainerKind = 'ATA' | 'MEI' | 'DEF' | 'GOL' | 'UNI';

export interface Trainer {
  kind: TrainerKind;
  playerId: number | null;
  /** ciclos já cumpridos do treino atual (termina em 1 ciclo) */
  locked: boolean;
}

export interface MoneyBook {
  tv: number;
  gate: number;
  sponsor: number;
  prize: number;
  sales: number;
  wages: number;
  upkeep: number;
  purchases: number;
}

export interface ClubFinance {
  season: MoneyBook;
  lastSeason: MoneyBook | null;
}

export interface Listing {
  playerId: number;
  clubId: string;
  price: number;
  day: number;
  sale: boolean;
}

export type OfferStatus = 'pendente' | 'aceita' | 'recusada' | 'contraproposta' | 'cancelada';

export interface Offer {
  id: number;
  playerId: number;
  from: string;
  to: string;
  amount: number;
  counter?: number;
  status: OfferStatus;
  day: number;
  /** dia em que a resposta sai */
  answerDay: number;
}

export interface TransferRecord {
  season: number;
  date: string;
  playerId: number;
  name: string;
  from: string | null;
  to: string;
  fee: number;
  ovr: number;
  age: number;
}

export interface MarketState {
  listings: Listing[];
  offers: Offer[];
  history: TransferRecord[];
  nextOfferId: number;
  /** transferências por temporada (contagem) */
  countBySeason: Record<number, number>;
}

export interface SeasonArchive {
  season: number;
  champions: Record<string, string>;
  topScorers: Record<string, { playerId: number; name: string; clubId: string | null; goals: number }>;
  /** nome de cada competição da temporada */
  names?: Record<string, string>;
  awards?: SeasonAwards;
}

export interface AwardEntry {
  playerId: number;
  name: string;
  clubId: string | null;
  pos: Pos;
  /** gols, nota média ou pontuação, conforme o prêmio */
  value: number;
}

export interface SeasonAwards {
  /** Bola de Ouro: os 3 primeiros */
  ballonDor: AwardEntry[];
  goldenBoot: AwardEntry | null;
  revelation: AwardEntry | null;
  /** Time do Ano (4-3-3) */
  teamOfYear: AwardEntry[];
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
  /** rodada (ligas, fase de liga e grupos) ou número da fase + 1 (mata-mata) */
  round: number;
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
  /** copas/continentais: índice da fase em Competition.stages */
  stage?: number;
  /** jogo de ida (1) ou volta (2) */
  leg?: 1 | 2;
  /** índice do confronto em Competition.ties */
  tie?: number;
  /** índice do grupo em Competition.groups */
  group?: number;
  /** campo neutro (finais) */
  neutral?: boolean;
}

export type StageKind = 'liga' | 'grupos' | 'mata';
export type CompFormat = 'copa' | 'ucl' | 'lib' | 'sula' | 'mundial';

export interface Stage {
  key: string;
  name: string;
  kind: StageKind;
  legs: 1 | 2;
  /** datas (ISO) reservadas para a fase */
  dates: string[];
  /** os mesmos dias como índices do calendário */
  days: number[];
  neutral?: boolean;
  drawn: boolean;
  done: boolean;
}

/** confronto de mata-mata; `a` é o cabeça de chave (manda o jogo de volta / o jogo único) */
export interface Tie {
  stage: number;
  a: string;
  b: string;
  fixtureIds: string[];
  winner?: string;
}

export interface Group {
  name: string;
  clubs: string[];
  table: StandingRow[];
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
  /** vice (finais de copas/continentais) */
  runnerUp?: string;
  /** 'nacional' (liga e copas), 'continental' ou 'mundial' */
  scope?: 'nacional' | 'continental' | 'mundial';
  /** país (competições nacionais) */
  country?: string;
  /** formato (define fases, sorteios, vagas e prêmios) */
  format?: CompFormat;
  stages?: Stage[];
  ties?: Tie[];
  groups?: Group[];
  /** notas da última rodada da liga (playerId, nota) para o Time da Rodada */
  roundRatings?: { round: number; list: [number, number][] };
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
  market: MarketState;
  archive: SeasonArchive[];
  humanClubId: string | null;
  settings: SimSettings;
  /** teto de potencial (data/escala.json) */
  potMax: number;
  /** referência para o controle de distribuição dos regens: nº de jogadores 85+ e 80+ no início */
  talentTarget: { over85: number; over80: number };
  /** razão (atual / alvo) de jogadores 80+ e 85+; > 1 freia a evolução dos bons jogadores, < 1 acelera */
  talentPressure: { p80: number; p85: number };
  /** carreira do humano (créditos, treino, olheiro); ausente em saves antigos até ensureCareer */
  career?: CareerState;
  /** grupos de clubes sem liga (sul-americanos, convidados do Mundial) */
  supportGroups?: SupportGroup[];
  qualification?: Qualification;
}

export interface ScoutFilters {
  sector: Sector | 'ALL';
  pos: Pos | null;
  minOvr: number;
  maxOvr: number;
  maxAge: number;
  nationality: string | null;
  leagueId: string | null;
}

export interface ScoutState {
  filters: ScoutFilters;
  /** dia (índice do calendário) em que a busca termina */
  readyDay: number;
  /** ids encontrados (null enquanto a busca não termina) */
  results: number[] | null;
}

export interface TrainingLogEntry {
  day: number;
  playerId: number;
  kind: TrainerKind;
  success: boolean;
  /** overall depois do ciclo */
  ovr: number;
}

export interface CareerState {
  /** créditos de treino (moeda gratuita: vitórias, objetivo, bônus) */
  credits: number;
  /** o auxiliar escolhe os treinados todo dia */
  autoTraining: boolean;
  scout: ScoutState | null;
  /** últimos ciclos de treino do clube humano */
  trainingLog: TrainingLogEntry[];
  /** contagem de buscas (deixa cada busca do olheiro diferente) */
  scoutCount: number;
  /** títulos conquistados pelo humano */
  trophies?: { season: number; compId: string; name: string }[];
  /** experiência e nível do manager (marco 7) */
  xp?: number;
  level?: number;
  board?: BoardState;
  sponsor?: SponsorDeal | null;
  /** clubes que o humano já treinou */
  jobs?: { clubId: string; season: number }[];
  /** temporada em que o advogado já foi usado */
  lawyerSeason?: number;
  /** dia de jogo em que a fisioterapia já foi usada */
  physioDay?: number;
}

export interface BoardState {
  /** confiança da diretoria 0..100 */
  confidence: number;
  /** objetivo da temporada, fixado no início dela */
  objective: { season: number; clubId: string; pos: number } | null;
  /** demitido: propostas de outros clubes esperando a escolha */
  fired: { fromClub: string; offers: string[]; day: number } | null;
}

export interface SponsorDeal {
  name: string;
  kind: 'pontual' | 'fixo' | 'vitoria' | 'objetivo';
  /** valor fixo por temporada (M) */
  fixed: number;
  perWin: number;
  objectiveBonus: number;
  titleBonus: number;
  /** última temporada do contrato */
  untilSeason: number;
}

export interface LeagueInfo {
  id: string;
  name: string;
  country: string;
  tiebreak: TiebreakKey[];
  tv: number;
  tier: number;
  clubIds: string[];
  cup?: string;
  leagueCup?: string;
  uclSlots?: number;
  libSlots?: number;
  sulaSlots?: number;
}

export interface SupportGroup {
  id: string;
  name: string;
  /** joga a Libertadores */
  libertadores: boolean;
  clubIds: string[];
}

/** vagas para as continentais da próxima temporada (definidas no fim da anterior) */
export interface Qualification {
  ucl: string[];
  lib: string[];
  /** clubes brasileiros na Sul-Americana (os outros 8 vêm da Libertadores) */
  sula: string[];
}
