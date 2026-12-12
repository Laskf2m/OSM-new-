// Partida ao vivo: relógio acelerado, narração, estatísticas, substituições e mudanças de tática.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame, useWorld } from '../store';
import { Crest } from '../components/Crest';
import { narrate, type Line } from '../narration';
import { ovr } from '../../sim/player/ratings';
import type { Style } from '../../sim/types';
import { fixtureLabel } from '../../sim/competition/cups';
import { firstLegAggregate } from '../../sim/world';
import { loadPrefs } from '../save';
import * as sfx from '../sound';

const SPEEDS = [
  { label: '1x', ms: 1000 },
  { label: '2x', ms: 450 },
  { label: '4x', ms: 200 },
  { label: '8x', ms: 70 },
];
const STYLES: [Style, string][] = [['ofensivo', 'Ofensivo'], ['equilibrado', 'Equilibrado'], ['contra-ataque', 'Contra-ataque'], ['defensivo', 'Defensivo']];

export function LiveMatch() {
  const world = useWorld();
  const live = useGame((s) => s.live);
  const finishLive = useGame((s) => s.finishLive);
  const go = useGame((s) => s.go);
  const [, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [prefs] = useState(loadPrefs);
  const [speed, setSpeed] = useState(prefs.liveSpeed);
  const [panel, setPanel] = useState<'none' | 'subs' | 'tactics'>('none');
  const [outSel, setOutSel] = useState<number | null>(null);
  const seenHalf = useRef(false);
  const seenET = useRef(false);
  const mySideRef = useRef<0 | 1>(0);
  const [flash, setFlash] = useState<{ mine: boolean; id: number } | null>(null);
  useEffect(() => { sfx.whistle(1); }, []);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1700);
    return () => clearTimeout(t);
  }, [flash]);

  const sim = live?.sim;
  const f = live ? world.fixtures[live.fixtureId] : null;
  const mySide: 0 | 1 = f && f.away === world.humanClubId ? 1 : 0;
  mySideRef.current = mySide;

  useEffect(() => {
    if (!sim || !running || sim.finished) return;
    const t = setInterval(() => {
      const before = sim.events.length;
      sim.step();
      const fresh = sim.events.slice(before);
      if (fresh.some((e) => e.k === 'half') && !seenHalf.current) { seenHalf.current = true; if (prefs.pauseAtHalf) setRunning(false); }
      if (fresh.some((e) => e.k === 'et-start') && !seenET.current) { seenET.current = true; setRunning(false); }
      for (const e of fresh) {
        if (e.k === 'goal' || e.k === 'penalty') {
          const mine = e.s === mySideRef.current;
          sfx.goal(mine);
          setFlash({ mine, id: Date.now() });
        } else if (e.k === 'half') sfx.whistle(2);
        else if (e.k === 'red' || e.k === 'second-yellow') sfx.card(true);
        else if (e.k === 'et-start') sfx.whistle(1);
      }
      if (sim.finished) {
        setRunning(false);
        sfx.whistle(3);
        const [h, a] = sim.score;
        const my = mySideRef.current === 0 ? h - a : a - h;
        setTimeout(() => sfx.result(my > 0 ? 'V' : my < 0 ? 'D' : 'E'), 1100);
      }
      setTick((x) => x + 1);
    }, SPEEDS[speed].ms);
    return () => clearInterval(t);
  }, [sim, running, speed, prefs.pauseAtHalf]);

  const home = f ? world.clubs[f.home] : null;
  const away = f ? world.clubs[f.away] : null;
  const names: [string, string] = [home?.name ?? '', away?.name ?? ''];
  const lines: Line[] = useMemo(() => {
    if (!sim) return [];
    return sim.events.map((e, i) => narrate(world, e, i, names)).filter((x): x is Line => !!x).reverse();
  }, [sim, sim?.events.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sim || !f || !home || !away) {
    return <div className="content"><div className="page"><p>Nenhuma partida em andamento.</p><button className="btn" onClick={() => go('home')}>Início</button></div></div>;
  }

  const [hg, ag] = sim.score;
  const agg = firstLegAggregate(world, f);
  const st = sim.stats;
  const totalPoss = Math.max(1, st[0].possession + st[1].possession);
  const statRow = (label: string, a: number, b: number, pct = false) => {
    const t = Math.max(1, a + b);
    return (
      <div className="lstat" key={label}>
        <b>{pct ? `${Math.round((a / t) * 100)}%` : a}</b>
        <div className="lstat-mid">
          <span>{label}</span>
          <div className="lstat-bar"><i style={{ width: `${(a / t) * 100}%` }} /></div>
        </div>
        <b>{pct ? `${Math.round((b / t) * 100)}%` : b}</b>
      </div>
    );
  };

  const onPitch = sim.onPitch(mySide);
  const bench = sim.benchOf(mySide);
  const myTactics = sim.tacticsOf(mySide);
  const halfLabel = sim.finished ? 'Fim de jogo' : seenHalf.current && sim.clock === 45 && !running ? 'Intervalo' : sim.clock <= 45 && !seenHalf.current ? '1º tempo' : sim.clock > 90 ? 'Prorrogação' : '2º tempo';

  return (
    <div className="content live">
      <div className="page">
        {flash && <div key={flash.id} className={`goal-flash ${flash.mine ? 'mine' : 'theirs'}`}>GOL!</div>}
        <section className="scoreboard">
          <div className="sb-team right"><span className="upper ellipsis">{home.name}</span><Crest spec={home.crest} size={60} /></div>
          <div className="sb-center">
            <div className="sb-score">{hg} <span>–</span> {ag}</div>
            <div className="sb-clock">{sim.finished ? 'FIM' : `${sim.clock}'`}</div>
            <div className="sb-half muted">{halfLabel}</div>
            {agg && <div className="sb-agg">Agregado {agg[0] + hg} – {agg[1] + ag}</div>}
          </div>
          <div className="sb-team"><Crest spec={away.crest} size={60} /><span className="upper ellipsis">{away.name}</span></div>
          <div className="sb-comp muted">{fixtureLabel(world, f)}</div>
        </section>

        <section className="live-controls">
          {!sim.finished ? (
            <>
              <button className="btn green small" onClick={() => setRunning(!running)}>{running ? '⏸ Pausar' : seenHalf.current && sim.clock === 45 ? '▶ 2º tempo' : '▶ Continuar'}</button>
              <div className="seg">{SPEEDS.map((s, i) => <button key={s.label} className={speed === i ? 'on' : ''} onClick={() => setSpeed(i)}>{s.label}</button>)}</div>
              <button className="btn small" onClick={() => { setPanel(panel === 'subs' ? 'none' : 'subs'); setRunning(false); }}>🔄 Substituições ({sim.subsLeft(mySide)})</button>
              <button className="btn small" onClick={() => { setPanel(panel === 'tactics' ? 'none' : 'tactics'); setRunning(false); }}>📋 Tática</button>
              <button className="btn dark small" onClick={() => { while (sim.step()); setRunning(false); setTick((x) => x + 1); }}>⏭ Pular para o fim</button>
            </>
          ) : (
            <button className="btn green" onClick={finishLive}>Continuar</button>
          )}
        </section>

        {panel === 'subs' && !sim.finished && (
          <section className="panel subs-panel">
            <div className="subs-cols">
              <div>
                <h3>Em campo</h3>
                {onPitch.map((o) => {
                  const p = world.players[o.id];
                  return (
                    <button key={o.id} className={`sub-row ${outSel === o.id ? 'on' : ''}`} onClick={() => setOutSel(o.id)}>
                      <span className="sub-pos">{o.slot}</span><span className="grow ellipsis">{p.name}</span>
                      <span className="muted">{ovr(p)}</span><span className={o.fit < 60 ? 'bad' : ''}>{Math.round(o.fit)}%</span>
                    </button>
                  );
                })}
              </div>
              <div>
                <h3>Banco</h3>
                {bench.length === 0 && <p className="muted">Ninguém no banco.</p>}
                {bench.map((p) => (
                  <button key={p.id} className="sub-row" disabled={outSel === null || sim.subsLeft(mySide) <= 0}
                    onClick={() => { if (outSel !== null && sim.substitute(mySide, outSel, p.id)) { setOutSel(null); setTick((x) => x + 1); } }}>
                    <span className="sub-pos">{p.pos}</span><span className="grow ellipsis">{p.name}</span>
                    <span className="muted">{ovr(p)}</span><span>{Math.round(p.fitness)}%</span>
                  </button>
                ))}
              </div>
            </div>
            <p className="muted">Escolha quem sai (esquerda) e depois quem entra (direita).</p>
          </section>
        )}

        {panel === 'tactics' && !sim.finished && (
          <section className="panel">
            <div className="field"><span>Estilo</span>
              <div className="seg">{STYLES.map(([v, l]) => <button key={v} className={myTactics.style === v ? 'on' : ''} onClick={() => { sim.setTactics(mySide, { style: v }); setTick((x) => x + 1); }}>{l}</button>)}</div>
            </div>
            <div className="field"><span>Pressão</span>
              <div className="seg">{['Baixa', 'Normal', 'Alta'].map((l, i) => <button key={l} className={myTactics.pressing === i + 1 ? 'on' : ''} onClick={() => { sim.setTactics(mySide, { pressing: (i + 1) as 1 | 2 | 3 }); setTick((x) => x + 1); }}>{l}</button>)}</div>
            </div>
            <div className="field"><span>Linha</span>
              <div className="seg">{['Recuada', 'Normal', 'Adiantada'].map((l, i) => <button key={l} className={myTactics.line === i + 1 ? 'on' : ''} onClick={() => { sim.setTactics(mySide, { line: (i + 1) as 1 | 2 | 3 }); setTick((x) => x + 1); }}>{l}</button>)}</div>
            </div>
          </section>
        )}

        <section className="live-grid">
          <div className="panel feed">
            {lines.map((l, i) => (
              <div key={lines.length - i} className={`feed-line ${l.strong ? 'strong' : ''} ${l.side === null ? '' : l.side === mySide ? 'mine' : 'theirs'}`}>
                <span className="feed-min">{l.m}'</span><span className="feed-icon">{l.icon}</span><span>{l.text}</span>
              </div>
            ))}
          </div>
          <div className="panel live-stats">
            {statRow('Posse de bola', st[0].possession, st[1].possession, true)}
            {statRow('Finalizações', st[0].shots, st[1].shots)}
            {statRow('No alvo', st[0].onTarget, st[1].onTarget)}
            {statRow('Escanteios', st[0].corners, st[1].corners)}
            {statRow('Faltas', st[0].fouls, st[1].fouls)}
            {statRow('Cartões', st[0].yellows + st[0].reds, st[1].yellows + st[1].reds)}
            {statRow('Impedimentos', st[0].offsides, st[1].offsides)}
            <p className="muted tiny">{totalPoss} minutos jogados</p>
          </div>
        </section>
      </div>
    </div>
  );
}
