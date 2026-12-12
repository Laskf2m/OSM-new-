// Estado da interface (Zustand). O World é um objeto JSON mutado pela simulação;
// depois de cada mudança chamamos bump() para a tela redesenhar.
import { create } from 'zustand';
import type { MatchResult } from '../sim/match/engine';
import { MatchSim } from '../sim/match/engine';
import type { NewsItem, TransferRecord, World } from '../sim/types';
import { advanceDay, createFixtureSim, isSeasonOver } from '../sim/world';
import { fixtureToday, leaguePosition, boardObjective } from '../sim/career/career';
import { careerSeasonEnd, ensureCareer, type CareerSeasonEnd } from '../sim/career/progress';
import { acceptJob, fixObjective } from '../sim/career/club';
import { startNextSeason, type SeasonEndReport } from '../sim/season/endOfSeason';
import { daysBetween } from '../sim/calendar/season';
import { saveWorld } from './save';
import * as sfx from './sound';

export type Screen = 'start' | 'newgame' | 'home' | 'squad' | 'lineup' | 'competitions' | 'live' | 'training' | 'market' | 'soon'
  | 'calendar' | 'board' | 'stadium' | 'sponsors' | 'doctor' | 'lawyer' | 'analyst' | 'press' | 'rivals' | 'settings';
export type MarketTab = 'lista' | 'olheiro' | 'vender' | 'negociacoes' | 'historico';
export interface Toast { text: string; kind: 'ok' | 'bad'; id: number }

export interface MyResult {
  fixtureId: string;
  result: MatchResult;
}

export interface PeriodReport {
  title: string;
  days: number;
  myResults: MyResult[];
  /** jogos da minha liga no último dia (para o resumo de um dia só) */
  leagueToday: string[];
  transfers: TransferRecord[];
  news: NewsItem[];
  seasonOver: boolean;
  /** evoluções no treino: playerId → pontos ganhos */
  trainingGains: Record<number, number>;
  /** propostas novas recebidas pelos meus jogadores */
  newOffers: number;
}

export interface SeasonReport {
  season: number;
  position: number;
  objective: number;
  end: SeasonEndReport;
  /** créditos de treino ganhos no fim da temporada */
  credits: number;
  /** avaliação da diretoria, xp e bônus do patrocinador */
  career: CareerSeasonEnd;
}

interface Busy {
  label: string;
  done: number;
  total: number;
}

interface GameState {
  world: World | null;
  rev: number;
  screen: Screen;
  soonTitle: string;
  menuOpen: boolean;
  playerSheet: number | null;
  report: PeriodReport | null;
  seasonReport: SeasonReport | null;
  busy: Busy | null;
  live: { fixtureId: string; sim: MatchSim } | null;
  /** comparação de competição aberta na tela de competições */
  compId: string | null;
  marketTab: MarketTab;
  toast: Toast | null;
  bump: () => void;
  openMarket: (tab: MarketTab) => void;
  setMarketTab: (tab: MarketTab) => void;
  /** mensagem curta no rodapé; `null` = sucesso sem mensagem */
  notify: (text: string | null, kind?: 'ok' | 'bad') => void;
  clearToast: () => void;
  go: (s: Screen, soonTitle?: string) => void;
  setMenu: (open: boolean) => void;
  openPlayer: (id: number | null) => void;
  closeReport: () => void;
  closeSeasonReport: () => void;
  setComp: (id: string) => void;
  /** slot do save do jogo aberto */
  slotId: string;
  loadGame: (w: World, slotId: string) => void;
  quitToStart: () => void;
  playToday: () => Promise<void>;
  advanceUntilMyMatch: () => Promise<void>;
  advanceWeek: () => Promise<void>;
  simulateSeason: () => Promise<void>;
  startLive: () => void;
  finishLive: () => void;
  nextSeason: () => void;
  takeJob: (clubId: string) => void;
  save: () => Promise<void>;
}

const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0));

export const useGame = create<GameState>((set, get) => {
  /** roda dias até `stop` dizer chega; joga meus jogos no modo instantâneo */
  async function runDays(title: string, stop: (w: World, played: number) => boolean, maxDays: number) {
    const w = get().world;
    if (!w || get().busy || get().live) return;
    const human = w.humanClubId;
    const startNews = w.news.length;
    const startHist = w.market.history.length;
    const startOffer = w.market.nextOfferId;
    const report: PeriodReport = { title, days: 0, myResults: [], leagueToday: [], transfers: [], news: [], seasonOver: false, trainingGains: {}, newOffers: 0 };
    const total = Math.max(1, Math.min(maxDays, w.calendar.length - w.day));
    set({ busy: { label: title, done: 0, total } });
    await nextFrame();
    let lastFrame = performance.now();
    while (!isSeasonOver(w) && report.days < maxDays && !stop(w, report.days) && !w.career?.board?.fired) {
      const gdIndex = w.day;
      const r = advanceDay(w, { keepEventsFor: human ? [human] : [] });
      report.days++;
      for (const t of r.humanTraining) if (t.success) report.trainingGains[t.playerId] = (report.trainingGains[t.playerId] ?? 0) + 1;
      for (const x of r.results) {
        const f = w.fixtures[x.fixtureId];
        if (human && (f.home === human || f.away === human)) report.myResults.push(x);
      }
      report.leagueToday = leagueFixturesOfDay(w, gdIndex);
      if (performance.now() - lastFrame > 60) {
        set({ busy: { label: title, done: report.days, total } });
        await nextFrame();
        lastFrame = performance.now();
      }
    }
    report.seasonOver = isSeasonOver(w);
    report.news = w.news.slice(startNews).filter((n) => !human || n.clubIds?.includes(human));
    report.transfers = w.market.history.slice(startHist).filter((t) => t.from === human || t.to === human);
    report.newOffers = countNewOffers(w, startOffer);
    set((s) => ({ busy: null, rev: s.rev + 1, report }));
    void get().save();
  }

  function countNewOffers(w: World, fromId: number): number {
    return w.market.offers.filter((o) => o.id >= fromId && o.to === w.humanClubId && o.status === 'pendente').length;
  }

  function trainingGainsOf(r: { humanTraining: { success: boolean; playerId: number }[] }): Record<number, number> {
    const out: Record<number, number> = {};
    for (const t of r.humanTraining) if (t.success) out[t.playerId] = (out[t.playerId] ?? 0) + 1;
    return out;
  }

  function leagueFixturesOfDay(w: World, dayIndex: number): string[] {
    const human = w.humanClubId;
    const gd = w.calendar[dayIndex];
    if (!gd || !human) return [];
    // a competição do meu jogo do dia (liga, copa ou continental)
    const mine = gd.fixtureIds.map((id) => w.fixtures[id]).find((f) => f.home === human || f.away === human);
    const comp = mine?.comp ?? w.clubs[human].leagueId;
    return gd.fixtureIds.filter((id) => w.fixtures[id].comp === comp);
  }

  return {
    world: null,
    rev: 0,
    screen: 'start',
    soonTitle: '',
    menuOpen: false,
    playerSheet: null,
    report: null,
    seasonReport: null,
    busy: null,
    live: null,
    compId: null,
    marketTab: 'lista',
    toast: null,
    bump: () => set((s) => ({ rev: s.rev + 1 })),
    openMarket: (marketTab) => set({ screen: 'market', marketTab, menuOpen: false, playerSheet: null }),
    setMarketTab: (marketTab) => set({ marketTab }),
    notify: (text, kind = 'ok') => {
      if (text) sfx.ding(kind === 'ok');
      set((s) => ({ rev: s.rev + 1, toast: text ? { text, kind, id: Date.now() } : s.toast }));
      void get().save();
    },
    clearToast: () => set({ toast: null }),
    go: (screen, soonTitle = '') => set({ screen, soonTitle, menuOpen: false }),
    setMenu: (menuOpen) => set({ menuOpen }),
    openPlayer: (playerSheet) => set({ playerSheet }),
    closeReport: () => set({ report: null }),
    closeSeasonReport: () => set({ seasonReport: null }),
    setComp: (compId) => set({ compId }),
    slotId: 'auto',
    loadGame: (world, slotId) => {
      if (world.humanClubId) { ensureCareer(world); fixObjective(world); }
      set({ world, slotId, screen: 'home', rev: 0, report: null, seasonReport: null, live: null, compId: null });
    },
    quitToStart: () => set({ world: null, screen: 'start', menuOpen: false, live: null, report: null }),

    playToday: () => runDays('Avançando o dia', (_w, played) => played >= 1, 1),

    advanceUntilMyMatch: () => {
      const w = get().world;
      if (!w?.humanClubId) return Promise.resolve();
      const human = w.humanClubId;
      return runDays('Avançando até a sua partida', (ww) => fixtureToday(ww, human) !== null, 400);
    },

    advanceWeek: () => {
      const w = get().world;
      if (!w) return Promise.resolve();
      const from = w.calendar[w.day]?.date;
      return runDays('Avançando 1 semana', (ww) => !from || !ww.calendar[ww.day] || daysBetween(from, ww.calendar[ww.day].date) >= 7, 400);
    },

    simulateSeason: () => runDays('Simulando até o fim da temporada', () => false, 1000),

    startLive: () => {
      const w = get().world;
      if (!w?.humanClubId || get().busy) return;
      const f = fixtureToday(w, w.humanClubId);
      if (!f) return;
      set({ live: { fixtureId: f.id, sim: createFixtureSim(w, f) }, screen: 'live', menuOpen: false });
    },

    finishLive: () => {
      const { world: w, live } = get();
      if (!w || !live) return;
      while (live.sim.step());
      const result = live.sim.result();
      const human = w.humanClubId;
      const gdIndex = w.day;
      const startNews = w.news.length;
      const startHist = w.market.history.length;
      const startOffer = w.market.nextOfferId;
      const day = advanceDay(w, { played: { [live.fixtureId]: result }, keepEventsFor: human ? [human] : [] });
      const report: PeriodReport = {
        title: 'Fim de jogo', days: 1, myResults: [{ fixtureId: live.fixtureId, result }],
        leagueToday: leagueFixturesOfDay(w, gdIndex),
        transfers: w.market.history.slice(startHist).filter((t) => t.from === human || t.to === human),
        news: w.news.slice(startNews).filter((n) => !human || n.clubIds?.includes(human)),
        seasonOver: isSeasonOver(w),
        trainingGains: trainingGainsOf(day),
        newOffers: countNewOffers(w, startOffer),
      };
      set((s) => ({ live: null, screen: 'home', rev: s.rev + 1, report }));
      void get().save();
    },

    nextSeason: () => {
      const w = get().world;
      if (!w || !isSeasonOver(w)) return;
      const human = w.humanClubId;
      const position = human ? leaguePosition(w, human) : 0;
      const objective = human ? boardObjective(w, human) : 0;
      const season = w.season;
      const career = careerSeasonEnd(w, position, objective);
      const end = startNextSeason(w);
      fixObjective(w);
      set((s) => ({ rev: s.rev + 1, report: null, seasonReport: { season, position, objective, end, credits: career.credits, career }, screen: 'home' }));
      void get().save();
    },

    takeJob: (clubId) => {
      const w = get().world;
      if (!w) return;
      acceptJob(w, clubId);
      set((s) => ({ rev: s.rev + 1, screen: 'home', compId: null }));
      void get().save();
    },

    save: async () => {
      const w = get().world;
      if (!w) return;
      try {
        await saveWorld(w, get().slotId);
      } catch (e) {
        console.error('falha ao salvar', e);
      }
    },
  };
});

/** atalho: lê o mundo e assina as mudanças (rev) */
export function useWorld(): World {
  useGame((s) => s.rev);
  const w = useGame((s) => s.world);
  if (!w) throw new Error('sem jogo carregado');
  return w;
}

// depuração: ?debug na URL expõe o estado (usado nos testes de navegador)
if (typeof window !== 'undefined' && (import.meta.env.DEV || window.location.search.includes('debug'))) {
  (window as unknown as { __mse: typeof useGame }).__mse = useGame;
}
