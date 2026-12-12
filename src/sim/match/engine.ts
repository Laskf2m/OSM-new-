// Motor de partida minuto a minuto.
// Uso: const m = new MatchSim(home, away, rng, opts); while (m.step()); m.result()
// O modo ao vivo chama step() no ritmo do relógio e pode chamar setTactics()/substitute().

import type { Player, Pos, Sector, Tactics } from '../types';
import type { Rng } from '../rng';
import { FORMATIONS, SECTOR_OF } from '../team/formations';
import { fitnessFactor, formFactor, moraleFactor, slotRating } from '../player/ratings';

/** parâmetros calibrados com scripts/calibrate-matches.ts (10.000 jogos) */
export const PARAMS = {
  possExp: 3.0,
  attackRate: 0.5,
  shotBase: 0.5,
  shotExp: 2.4,
  onTarget: 0.34,
  goalBase: 0.284,
  finishExp: 1.2,
  bigChance: 0.22,
  /** fração das finalizações que vem de bola parada (cabeceio) */
  setPiece: 0.15,
  bigChanceMult: 2.3,
  smallChanceMult: 0.62,
  home: 1.045,
  foulRate: 0.23,
  yellowPerFoul: 0.155,
  redPerFoul: 0.0015,
  penaltyPerAttack: 0.0055,
  offsidePerAttack: 0.075,
  injuryPerMin: 0.0018,
  fatiguePerMin: 0.14,
  /** desvio do "dia" do time (sorteado por partida): gera zebras realistas */
  daySd: 0.04,
  gameState: 0.05,
};

export type EventKind =
  | 'kickoff' | 'half' | 'fulltime' | 'et-start' | 'et-end'
  | 'shot' | 'save' | 'miss' | 'goal' | 'penalty' | 'pen-miss'
  | 'yellow' | 'second-yellow' | 'red' | 'foul' | 'offside' | 'corner'
  | 'injury' | 'sub' | 'shootout' | 'tactics';

export interface MatchEvent {
  m: number;
  k: EventKind;
  /** 0 = mandante, 1 = visitante */
  s: 0 | 1;
  p?: number;
  /** segundo jogador (assistência / quem entrou) */
  p2?: number;
  big?: boolean;
}

export interface SideStats {
  possession: number;
  shots: number;
  onTarget: number;
  corners: number;
  fouls: number;
  yellows: number;
  reds: number;
  offsides: number;
  saves: number;
  tackles: number;
}

export interface MatchSideInput {
  clubId: string;
  tactics: Tactics;
  /** 11 titulares na ordem dos slots da formação */
  starters: Player[];
  bench: Player[];
  /** IA faz substituições automaticamente */
  auto: boolean;
  /** bônus de preparação (ex.: 0.02 = +2%) */
  prep?: number;
}

export interface MatchOptions {
  ko?: boolean;
  /** campo neutro (final) */
  neutral?: boolean;
  referee?: number;
  injuries?: boolean;
  /** placar agregado do jogo de ida (para mata-mata de 2 jogos): [gols mandante atual, gols visitante atual] */
  aggregate?: [number, number];
}

interface OnPitch {
  p: Player;
  slot: Pos;
  fit: number;
  rating: number;
  yellow: boolean;
  from: number;
  injured: boolean;
}

interface SideState {
  input: MatchSideInput;
  tactics: Tactics;
  on: OnPitch[];
  bench: Player[];
  subsLeft: number;
  used: Map<number, { from: number; to: number; rating: number }>;
  goals: number;
  stats: SideStats;
  M: number; A: number; D: number; GK: number;
}

export interface PlayerMatchLine {
  id: number;
  side: 0 | 1;
  minutes: number;
  rating: number;
  started: boolean;
  goals: number;
  assists: number;
  yellow: number;
  red: boolean;
  saves: number;
  tackles: number;
  fitness: number;
}

export interface MatchResult {
  hg: number;
  ag: number;
  hp?: number;
  ap?: number;
  events: MatchEvent[];
  stats: [SideStats, SideStats];
  players: PlayerMatchLine[];
  motm: number;
  injuries: { id: number; days: number; kind: string }[];
  extraTime: boolean;
}

const newStats = (): SideStats => ({
  possession: 0, shots: 0, onTarget: 0, corners: 0, fouls: 0, yellows: 0, reds: 0, offsides: 0, saves: 0, tackles: 0,
});

const INJURIES: [string, number, number, number][] = [
  // tipo, dias (de calendário) mín, máx, peso
  ['Pancada', 3, 7, 35],
  ['Distensão muscular', 7, 14, 30],
  ['Lesão na coxa', 14, 28, 18],
  ['Entorse no tornozelo', 10, 25, 12],
  ['Lesão no joelho', 30, 90, 5],
];

export class MatchSim {
  minute = 0;
  finished = false;
  events: MatchEvent[] = [];
  private sides: [SideState, SideState];
  private dayForm: [number, number];
  private half = 1;
  private endFirst: number;
  private endSecond: number;
  private extraTime = false;
  private pens?: [number, number];
  private injuries: { id: number; days: number; kind: string }[] = [];
  private lineStats = new Map<number, { goals: number; assists: number; yellow: number; red: boolean; saves: number; tackles: number }>();

  constructor(home: MatchSideInput, away: MatchSideInput, private rng: Rng, private opts: MatchOptions = {}) {
    this.sides = [this.initSide(home), this.initSide(away)];
    this.dayForm = [Math.max(0.85, rng.normal(1, PARAMS.daySd)), Math.max(0.85, rng.normal(1, PARAMS.daySd))];
    this.endFirst = 45 + rng.int(1, 4);
    this.endSecond = 90 + rng.int(2, 6);
    this.events.push({ m: 0, k: 'kickoff', s: 0 });
    this.recompute();
  }

  private initSide(input: MatchSideInput): SideState {
    const slots = FORMATIONS[input.tactics.formation];
    const on: OnPitch[] = input.starters.map((p, i) => ({
      p, slot: slots[i]?.pos ?? p.pos, fit: p.fitness, rating: 6, yellow: false, from: 0, injured: false,
    }));
    const used = new Map<number, { from: number; to: number; rating: number }>();
    return {
      input, tactics: { ...input.tactics }, on, bench: [...input.bench], subsLeft: 5, used,
      goals: 0, stats: newStats(), M: 0, A: 0, D: 0, GK: 0,
    };
  }

  /** minuto exibido (acréscimos do 1º tempo aparecem como 45, do 2º como 90) */
  get clock(): number {
    if (this.half === 1) return Math.min(this.minute, 45);
    if (this.half === 2) return Math.min(this.minute, 90);
    return this.minute;
  }

  get score(): [number, number] {
    return [this.sides[0].goals, this.sides[1].goals];
  }

  get stats(): [SideStats, SideStats] {
    return [this.sides[0].stats, this.sides[1].stats];
  }

  /** jogadores em campo de um lado (para a UI ao vivo) */
  onPitch(side: 0 | 1): { id: number; slot: Pos; fit: number; rating: number }[] {
    return this.sides[side].on.map((o) => ({ id: o.p.id, slot: o.slot, fit: o.fit, rating: o.rating }));
  }

  benchOf(side: 0 | 1): Player[] {
    return this.sides[side].bench;
  }

  /** tática atual de um lado (cópia) */
  tacticsOf(side: 0 | 1): Tactics {
    return { ...this.sides[side].tactics };
  }

  subsLeft(side: 0 | 1): number {
    return this.sides[side].subsLeft;
  }

  setTactics(side: 0 | 1, t: Partial<Tactics>): void {
    const st = this.sides[side];
    const newFormation = t.formation && t.formation !== st.tactics.formation ? t.formation : null;
    st.tactics = { ...st.tactics, ...t };
    if (newFormation) {
      // realoca os jogadores em campo nos slots da nova formação (melhor encaixe)
      const slots = FORMATIONS[newFormation].map((s) => s.pos);
      const remaining = [...st.on];
      const assigned: OnPitch[] = [];
      for (const pos of slots) {
        if (remaining.length === 0) break;
        let bi = 0;
        let bv = -1;
        remaining.forEach((o, i) => {
          const v = slotRating(o.p, pos);
          if (v > bv) { bv = v; bi = i; }
        });
        const o = remaining.splice(bi, 1)[0];
        o.slot = pos;
        assigned.push(o);
      }
      st.on = assigned;
    }
    this.events.push({ m: this.clock, k: 'tactics', s: side });
    this.recompute();
  }

  /** substituição manual; retorna false se não for possível */
  substitute(side: 0 | 1, outId: number, inId: number): boolean {
    const st = this.sides[side];
    if (st.subsLeft <= 0) return false;
    const oi = st.on.findIndex((o) => o.p.id === outId);
    const bi = st.bench.findIndex((p) => p.id === inId);
    if (oi < 0 || bi < 0) return false;
    const out = st.on[oi];
    const inc = st.bench.splice(bi, 1)[0];
    st.used.set(out.p.id, { from: out.from, to: this.minute, rating: out.rating });
    st.on[oi] = { p: inc, slot: out.slot, fit: inc.fitness, rating: 6, yellow: false, from: this.clock, injured: false };
    st.subsLeft--;
    this.events.push({ m: this.clock, k: 'sub', s: side, p: out.p.id, p2: inc.id });
    this.recompute();
    return true;
  }

  private recompute(): void {
    for (let s = 0; s < 2; s++) {
      const st = this.sides[s];
      const t = st.tactics;
      const cnt: Record<Sector, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
      const sum: Record<Sector, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
      let midAta = 0, midDef = 0, nonMidMed = 0, nonMid = 0;
      for (const o of st.on) {
        const cond = fitnessFactor(o.fit) * moraleFactor(o.p.morale) * formFactor(o.p.form);
        const sec = SECTOR_OF[o.slot];
        cnt[sec]++;
        sum[sec] += slotRating(o.p, o.slot) * cond;
        if (sec === 'MEI') {
          midAta += o.p.ata * cond;
          midDef += o.p.def * cond;
        } else if (sec !== 'GOL') {
          nonMidMed += o.p.med * cond;
          nonMid++;
        }
      }
      const avg = (k: Sector) => (cnt[k] ? sum[k] / cnt[k] : 0);
      const nM = cnt.MEI, nA = cnt.ATA, nD = cnt.DEF;
      const mAta = nM ? midAta / nM : 50;
      const mDef = nM ? midDef / nM : 50;
      const nmMed = nonMid ? nonMidMed / nonMid : 50;
      let M = (nM ? avg('MEI') * 0.8 + nmMed * 0.2 : nmMed * 0.85) * (0.82 + 0.06 * nM);
      let A = (nA ? avg('ATA') * 0.7 + mAta * 0.3 : mAta * 0.85) * (0.9 + 0.033 * nA);
      let D = (nD ? avg('DEF') * 0.75 + mDef * 0.25 : mDef * 0.8) * (0.88 + 0.03 * nD);
      let GK = cnt.GOL ? avg('GOL') : 35;
      const missing = 11 - st.on.length;
      if (missing > 0) {
        const f = Math.pow(0.95, missing);
        M *= f; A *= f; D *= f;
      }
      switch (t.style) {
        case 'ofensivo': A *= 1.04; D *= 0.96; break;
        case 'defensivo': A *= 0.95; D *= 1.05; break;
        case 'contra-ataque': M *= 0.94; A *= 1.03; D *= 1.02; break;
        default: break;
      }
      if (t.pressing === 3) M *= 1.035;
      if (t.pressing === 1) M *= 0.97;
      if (t.line === 3) { M *= 1.02; D *= 0.98; }
      if (t.line === 1) { M *= 0.98; D *= 1.02; }
      // estado do jogo: quem vence recua um pouco; quem perde se lança
      const diff = st.goals - this.sides[1 - s].goals;
      if (diff > 0) { A *= 1 - PARAMS.gameState; D *= 1 + PARAMS.gameState * 0.6; }
      else if (diff < 0 && this.minute >= 55) { A *= 1 + PARAMS.gameState; D *= 1 - PARAMS.gameState * 0.8; }
      const bonus = (1 + (st.input.prep ?? 0)) * (s === 0 && !this.opts.neutral ? PARAMS.home : 1) * this.dayForm[s];
      st.M = M * bonus; st.A = A * bonus; st.D = D * bonus; st.GK = GK * bonus;
    }
  }

  private line(id: number) {
    let l = this.lineStats.get(id);
    if (!l) {
      l = { goals: 0, assists: 0, yellow: 0, red: false, saves: 0, tackles: 0 };
      this.lineStats.set(id, l);
    }
    return l;
  }

  private pickWeighted(on: OnPitch[], w: (o: OnPitch) => number, exclude?: OnPitch): OnPitch | undefined {
    const ws = on.map((o) => (o === exclude ? 0 : w(o)));
    if (ws.every((x) => x <= 0)) return undefined;
    return on[this.rng.weighted(ws)];
  }

  private tempo(s: SideState): number {
    if (s.tactics.style === 'ofensivo') return 1.08;
    if (s.tactics.style === 'defensivo') return 0.92;
    return 1;
  }

  /** avança 1 minuto; retorna false quando a partida terminou */
  step(): boolean {
    if (this.finished) return false;
    this.minute++;
    const r = this.rng;
    const [h, a] = this.sides;

    // posse
    const ph = Math.pow(h.M, PARAMS.possExp) / (Math.pow(h.M, PARAMS.possExp) + Math.pow(a.M, PARAMS.possExp));
    const si: 0 | 1 = r.next() < ph ? 0 : 1;
    const att = this.sides[si];
    const def = this.sides[1 - si];
    att.stats.possession++;

    // ataque
    if (r.chance(PARAMS.attackRate * this.tempo(att) * (def.tactics.style === 'ofensivo' ? 1.05 : 1))) {
      const lineMul = def.tactics.line === 3 ? 1.5 : def.tactics.line === 1 ? 0.6 : 1;
      if (r.chance(PARAMS.offsidePerAttack * lineMul)) {
        att.stats.offsides++;
        const o = this.pickWeighted(att.on, (x) => (SECTOR_OF[x.slot] === 'ATA' ? 3 : SECTOR_OF[x.slot] === 'MEI' ? 1 : 0));
        this.events.push({ m: this.clock, k: 'offside', s: si, p: o?.p.id });
      } else if (r.chance(PARAMS.penaltyPerAttack)) {
        this.penalty(si);
      } else {
        const ratio = att.A / Math.max(1, def.D);
        const counterBonus = att.tactics.style === 'contra-ataque' && def.tactics.style === 'ofensivo' ? 1.1 : 1;
        const pShot = Math.min(0.95, PARAMS.shotBase * Math.pow(ratio, PARAMS.shotExp) * counterBonus);
        if (r.chance(pShot)) this.shot(si);
        else {
          def.stats.tackles++;
          if (r.chance(0.08)) att.stats.corners++;
          const t = this.pickWeighted(def.on, (x) => (x.slot === 'ZC' || x.slot === 'VOL' ? 1.5 : x.slot === 'ZD' || x.slot === 'ZE' || x.slot === 'MC' ? 1 : x.slot === 'GL' ? 0 : 0.4));
          if (t) { t.rating += 0.06; this.line(t.p.id).tackles++; }
        }
      }
    }

    // faltas (cometidas por quem não tem a bola)
    const pressMul = def.tactics.pressing === 3 ? 1.2 : def.tactics.pressing === 1 ? 0.85 : 1;
    if (r.chance(PARAMS.foulRate * pressMul)) this.foul((1 - si) as 0 | 1);

    // lesões
    if (this.opts.injuries !== false) {
      for (let s = 0; s < 2; s++) {
        const st = this.sides[s];
        if (r.chance(PARAMS.injuryPerMin)) {
          const o = this.pickWeighted(st.on, (x) => (x.injured ? 0 : (2 - x.fit / 100) * (0.5 + x.p.injuryProne)));
          if (o) {
            o.injured = true;
            const k = r.weighted(INJURIES.map((i) => i[3]));
            const [kind, dmin, dmax] = INJURIES[k];
            this.injuries.push({ id: o.p.id, days: r.int(dmin, dmax), kind });
            this.events.push({ m: this.clock, k: 'injury', s: s as 0 | 1, p: o.p.id });
          }
        }
      }
    }

    // cansaço
    for (const st of this.sides) {
      const press = st.tactics.pressing === 3 ? 1.3 : st.tactics.pressing === 1 ? 0.85 : 1;
      for (const o of st.on) {
        const ageMul = 1 + Math.max(0, o.p.age - 30) * 0.04;
        o.fit = Math.max(20, o.fit - PARAMS.fatiguePerMin * press * ageMul * (o.slot === 'GL' ? 0.3 : 1));
      }
    }

    // IA: substituições
    for (let s = 0 as 0 | 1; s < 2; s = (s + 1) as 0 | 1) {
      if (this.sides[s].input.auto) this.aiSubs(s);
      else this.forcedInjurySub(s);
    }

    if (this.minute % 5 === 0) this.recompute();

    // fim de tempos
    if (this.half === 1 && this.minute >= this.endFirst) {
      this.half = 2;
      this.minute = 45;
      this.events.push({ m: 45, k: 'half', s: 0 });
    } else if (this.half === 2 && this.minute >= this.endSecond) {
      this.minute = 90;
      if (this.needsWinner()) {
        this.half = 3;
        this.extraTime = true;
        this.events.push({ m: 90, k: 'et-start', s: 0 });
      } else this.finish();
    } else if (this.half === 3 && this.minute >= 121) {
      this.minute = 120;
      this.events.push({ m: 120, k: 'et-end', s: 0 });
      if (this.needsWinner()) this.shootout();
      this.finish();
    }
    return !this.finished;
  }

  private needsWinner(): boolean {
    if (!this.opts.ko) return false;
    const [hg, ag] = this.score;
    if (this.opts.aggregate) {
      const [ah, aa] = this.opts.aggregate;
      return hg + ah === ag + aa;
    }
    return hg === ag;
  }

  private shot(si: 0 | 1): void {
    const r = this.rng;
    const att = this.sides[si];
    const def = this.sides[1 - si];
    // bola parada (escanteio/falta na área): cabeceio, em que zagueiros e altos aparecem
    const setPiece = r.chance(PARAMS.setPiece);
    const shooter = this.pickWeighted(att.on, (o) => {
      const sec = SECTOR_OF[o.slot];
      if (setPiece) {
        const w = o.slot === 'ZC' ? 3 : o.slot === 'AT' ? 2.2 : sec === 'DEF' ? 1.0 : sec === 'GOL' ? 0 : 0.8;
        return w * (o.injured ? 0.3 : 1);
      }
      const w = sec === 'ATA' ? (o.slot === 'AT' ? 2.7 : 2.2) : o.slot === 'MEI' ? 1.6 : sec === 'MEI' ? 1.05 : o.slot === 'ZC' ? 0.35 : sec === 'DEF' ? 0.45 : 0;
      return w * Math.pow(o.p.ata / 70, 1.15) * (o.injured ? 0.3 : 1);
    });
    if (!shooter) return;
    att.stats.shots++;
    const big = !setPiece && r.chance(PARAMS.bigChance);
    // no cabeceio a qualidade vem da força geral (defesa + ataque), não só da finalização
    const raw = setPiece ? Math.max(shooter.p.ata, 74 + (Math.max(shooter.p.def, shooter.p.ata) - 70) * 0.4) : shooter.p.ata;
    const q = raw * fitnessFactor(shooter.fit);
    const onT = Math.min(0.75, Math.max(0.15, PARAMS.onTarget + 0.004 * (q - 75) + (big ? 0.15 : 0)));
    if (!r.chance(onT)) {
      shooter.rating -= big ? 0.2 : 0.04;
      this.events.push({ m: this.clock, k: 'miss', s: si, p: shooter.p.id, big });
      if (r.chance(0.4)) { att.stats.corners++; }
      return;
    }
    att.stats.onTarget++;
    shooter.rating += 0.12;
    const gk = def.on.find((o) => o.slot === 'GL');
    const pGoal = Math.min(
      0.9,
      PARAMS.goalBase * Math.pow(q / Math.max(30, def.GK), PARAMS.finishExp) * (big ? PARAMS.bigChanceMult : PARAMS.smallChanceMult),
    );
    if (r.chance(pGoal)) {
      this.goal(si, shooter, r.chance(0.76));
    } else {
      def.stats.saves++;
      if (gk) { gk.rating += 0.28; this.line(gk.p.id).saves++; }
      this.events.push({ m: this.clock, k: 'save', s: si, p: shooter.p.id, p2: gk?.p.id, big });
      if (r.chance(0.45)) att.stats.corners++;
    }
  }

  private goal(si: 0 | 1, scorer: OnPitch, withAssist: boolean, penalty = false): void {
    const att = this.sides[si];
    const def = this.sides[1 - si];
    att.goals++;
    scorer.rating += 1.0;
    this.line(scorer.p.id).goals++;
    let assist: OnPitch | undefined;
    if (withAssist && !penalty) {
      assist = this.pickWeighted(att.on, (o) => {
        const sec = SECTOR_OF[o.slot];
        const w = sec === 'MEI' ? 2 * Math.pow(o.p.med / 70, 2) : sec === 'ATA' ? 1.5 * Math.pow(o.p.ata / 70, 2) : o.slot === 'ZD' || o.slot === 'ZE' ? 0.6 : o.slot === 'ZC' ? 0.15 : 0.02;
        return w;
      }, scorer);
      if (assist) { assist.rating += 0.6; this.line(assist.p.id).assists++; }
    }
    for (const o of def.on) {
      if (o.slot === 'GL') o.rating -= 0.3;
      else if (SECTOR_OF[o.slot] === 'DEF') o.rating -= 0.12;
    }
    this.events.push({ m: this.clock, k: penalty ? 'penalty' : 'goal', s: si, p: scorer.p.id, p2: assist?.p.id });
    this.recompute();
  }

  private penalty(si: 0 | 1): void {
    const att = this.sides[si];
    const def = this.sides[1 - si];
    const fouler = this.pickWeighted(def.on, (o) => (SECTOR_OF[o.slot] === 'DEF' ? 2 : o.slot === 'VOL' ? 1 : o.slot === 'GL' ? 0.3 : 0.2));
    if (fouler) { fouler.rating -= 0.3; def.stats.fouls++; }
    const takerId = att.tactics.penaltyTaker;
    const taker = att.on.find((o) => o.p.id === takerId) ?? [...att.on].sort((x, y) => y.p.ata - x.p.ata)[0];
    att.stats.shots++;
    const p = Math.min(0.92, Math.max(0.55, 0.76 + (taker.p.ata - def.GK) / 250));
    if (this.rng.chance(p)) {
      att.stats.onTarget++;
      this.goal(si, taker, false, true);
    } else {
      taker.rating -= 0.6;
      const gk = def.on.find((o) => o.slot === 'GL');
      if (gk && this.rng.chance(0.7)) { gk.rating += 0.8; def.stats.saves++; att.stats.onTarget++; this.line(gk.p.id).saves++; }
      this.events.push({ m: this.clock, k: 'pen-miss', s: si, p: taker.p.id, p2: gk?.p.id });
    }
  }

  private foul(side: 0 | 1): void {
    const st = this.sides[side];
    const r = this.rng;
    st.stats.fouls++;
    const f = this.pickWeighted(st.on, (o) => (o.slot === 'GL' ? 0.05 : SECTOR_OF[o.slot] === 'ATA' ? 0.6 : 1.2) * (o.yellow ? 0.35 : 1));
    if (!f) return;
    f.rating -= 0.04;
    const ref = 0.7 + ((this.opts.referee ?? 3) - 1) * 0.15;
    if (r.chance(PARAMS.redPerFoul * ref)) {
      this.sendOff(side, f, 'red');
    } else if (r.chance(PARAMS.yellowPerFoul * ref)) {
      st.stats.yellows++;
      this.line(f.p.id).yellow++;
      if (f.yellow) {
        this.sendOff(side, f, 'second-yellow');
      } else {
        f.yellow = true;
        f.rating -= 0.35;
        this.events.push({ m: this.clock, k: 'yellow', s: side, p: f.p.id });
      }
    } else {
      this.events.push({ m: this.clock, k: 'foul', s: side, p: f.p.id });
    }
  }

  private sendOff(side: 0 | 1, o: OnPitch, kind: 'red' | 'second-yellow'): void {
    const st = this.sides[side];
    st.stats.reds++;
    o.rating -= 1.8;
    this.line(o.p.id).red = true;
    st.used.set(o.p.id, { from: o.from, to: this.minute, rating: o.rating });
    st.on = st.on.filter((x) => x !== o);
    this.events.push({ m: this.clock, k: kind, s: side, p: o.p.id });
    // goleiro expulso: um jogador de linha vai para o gol (IA troca se puder)
    if (o.slot === 'GL') {
      const gkBench = st.bench.find((p) => p.pos === 'GL');
      const victim = [...st.on].filter((x) => x.slot !== 'GL').sort((x, y) => (SECTOR_OF[x.slot] === 'ATA' ? -1 : 0) - (SECTOR_OF[y.slot] === 'ATA' ? -1 : 0))[0];
      if (gkBench && st.subsLeft > 0 && victim) {
        st.used.set(victim.p.id, { from: victim.from, to: this.minute, rating: victim.rating });
        const idx = st.on.indexOf(victim);
        st.bench = st.bench.filter((p) => p !== gkBench);
        st.on[idx] = { p: gkBench, slot: 'GL', fit: gkBench.fitness, rating: 6, yellow: false, from: this.clock, injured: false };
        st.subsLeft--;
        this.events.push({ m: this.clock, k: 'sub', s: side, p: victim.p.id, p2: gkBench.id });
      } else if (victim) {
        victim.slot = 'GL';
      }
    }
    this.recompute();
  }

  private bestBenchFor(st: SideState, slot: Pos): Player | undefined {
    let best: Player | undefined;
    let bv = -1;
    for (const p of st.bench) {
      if (slot !== 'GL' && p.pos === 'GL') continue;
      const v = slotRating(p, slot) * fitnessFactor(p.fitness);
      if (v > bv) { bv = v; best = p; }
    }
    return best;
  }

  private forcedInjurySub(side: 0 | 1): void {
    // humano sem auto: lesionado sai sozinho só se houver substituição disponível no modo instantâneo
    // (no modo ao vivo a UI decide). Aqui não faz nada.
    void side;
  }

  private aiSubs(side: 0 | 1): void {
    const st = this.sides[side];
    if (st.subsLeft <= 0) return;
    const injured = st.on.find((o) => o.injured);
    if (injured) {
      const b = this.bestBenchFor(st, injured.slot);
      if (b) { this.substitute(side, injured.p.id, b.id); return; }
    }
    if (this.half !== 2) return;
    const windows = [60, 70, 78, 85];
    if (!windows.includes(this.minute)) return;
    const [my, their] = side === 0 ? this.score : [this.score[1], this.score[0]];
    const losing = my < their;
    let changes = this.minute === 60 ? 2 : 1;
    while (changes-- > 0 && st.subsLeft > 0) {
      let out: OnPitch | undefined;
      if (losing && this.minute >= 70) {
        out = [...st.on].filter((o) => SECTOR_OF[o.slot] === 'DEF' || o.slot === 'VOL').sort((x, y) => x.fit - y.fit)[0];
        if (out && st.on.filter((o) => SECTOR_OF[o.slot] === 'DEF').length <= 3) out = undefined;
        if (out) {
          const att = st.bench.filter((p) => SECTOR_OF[p.pos] === 'ATA').sort((x, y) => y.ata - x.ata)[0];
          if (att) {
            const idx = st.on.indexOf(out);
            this.substitute(side, out.p.id, att.id);
            st.on[idx].slot = att.pos;
            continue;
          }
        }
      }
      out = [...st.on].filter((o) => o.slot !== 'GL').sort((x, y) => x.fit + x.rating * 4 - (y.fit + y.rating * 4))[0];
      if (!out || out.fit > 72) break;
      const b = this.bestBenchFor(st, out.slot);
      if (!b) break;
      this.substitute(side, out.p.id, b.id);
    }
  }

  private shootout(): void {
    const r = this.rng;
    const takers = this.sides.map((st) => [...st.on].sort((x, y) => y.p.ata - x.p.ata));
    const sc: [number, number] = [0, 0];
    const kick = (s: 0 | 1, i: number) => {
      const list = takers[s];
      const t = list[i % list.length];
      const gk = this.sides[1 - s].GK;
      const ok = r.chance(Math.min(0.9, Math.max(0.55, 0.74 + (t.p.ata - gk) / 300)));
      if (ok) sc[s]++;
      this.events.push({ m: 120, k: 'shootout', s, p: t.p.id, big: ok });
    };
    for (let i = 0; i < 5; i++) {
      kick(0, i);
      if (sc[0] > sc[1] + (5 - i)) break;
      kick(1, i);
      if (Math.abs(sc[0] - sc[1]) > 4 - i) break;
    }
    let i = 5;
    while (sc[0] === sc[1] && i < 30) {
      kick(0, i);
      kick(1, i);
      i++;
    }
    this.pens = sc;
  }

  private finish(): void {
    this.finished = true;
    this.events.push({ m: this.clock, k: 'fulltime', s: 0 });
  }

  /** joga até o fim */
  run(): MatchResult {
    while (this.step());
    return this.result();
  }

  result(): MatchResult {
    const [hg, ag] = this.score;
    const lines: PlayerMatchLine[] = [];
    const total = this.extraTime ? 120 : 90;
    for (let s = 0 as 0 | 1; s < 2; s = (s + 1) as 0 | 1) {
      const st = this.sides[s];
      const my = s === 0 ? hg : ag;
      const their = s === 0 ? ag : hg;
      const res = my > their ? 0.3 : my < their ? -0.25 : 0;
      const clean = their === 0;
      const add = (p: Player, from: number, to: number, rating: number, fit: number, slot: Pos | null) => {
        const mins = Math.max(1, to - from);
        const l = this.lineStats.get(p.id);
        let rt = rating + res + (this.rng.normal(0, 0.25));
        if (clean && slot && (slot === 'GL' || SECTOR_OF[slot] === 'DEF') && mins >= 60) rt += slot === 'GL' ? 0.6 : 0.3;
        rt += (slotRating(p, slot ?? p.pos) - 75) / 40;
        if (mins < 20) rt = 6 + (rt - 6) * 0.5;
        rt = Math.round(Math.min(10, Math.max(3, rt)) * 10) / 10;
        lines.push({
          id: p.id, side: s, minutes: mins, rating: rt, started: from === 0,
          goals: l?.goals ?? 0, assists: l?.assists ?? 0, yellow: l?.yellow ?? 0, red: l?.red ?? false,
          saves: l?.saves ?? 0, tackles: l?.tackles ?? 0, fitness: Math.round(fit),
        });
      };
      for (const o of st.on) add(o.p, o.from, total, o.rating, o.fit, o.slot);
      for (const [id, u] of st.used) {
        const p = [...st.input.starters, ...st.input.bench].find((x) => x.id === id)!;
        add(p, u.from, u.to, u.rating, Math.max(20, p.fitness - (u.to - u.from) * PARAMS.fatiguePerMin), p.pos);
      }
    }
    // craque da partida: maior nota, desempate favorecendo o vencedor
    const winner = hg > ag ? 0 : ag > hg ? 1 : -1;
    const motm = [...lines].sort((x, y) => y.rating + (y.side === winner ? 0.05 : 0) - (x.rating + (x.side === winner ? 0.05 : 0)))[0];
    return {
      hg, ag, hp: this.pens?.[0], ap: this.pens?.[1],
      events: this.events, stats: this.stats, players: lines, motm: motm?.id ?? -1,
      injuries: this.injuries, extraTime: this.extraTime,
    };
  }
}
