// Escalação e táticas: arrastar e soltar (pointer events, funciona no toque) ou tocar em dois jogadores para trocar.
import { useRef, useState } from 'react';
import { useGame, useWorld } from '../store';
import { Flag } from '../components/Flag';
import { Meter, Status } from '../components/PlayerBits';
import { bestLineup, teamRatings } from '../../sim/team/lineup';
import { FORMATIONS, FORMATION_IDS, POSITIONS, familiarity } from '../../sim/team/formations';
import { isAvailable, ovr, slotRating } from '../../sim/player/ratings';
import type { Club, FormationId, Player, Style, World } from '../../sim/types';

type Ref = { kind: 'slot'; index: number } | { kind: 'res'; id: number };

const STYLES: [Style, string][] = [['ofensivo', 'Ofensivo'], ['equilibrado', 'Equilibrado'], ['contra-ataque', 'Contra-ataque'], ['defensivo', 'Defensivo']];
const LEVELS: Record<'pressing' | 'line', [string, string, string]> = {
  pressing: ['Baixa', 'Normal', 'Alta'],
  line: ['Recuada', 'Normal', 'Adiantada'],
};

/** banco = 9 melhores fora dos titulares, com pelo menos um goleiro */
function rebuildBench(world: World, club: Club): void {
  const starters = new Set(club.lineup);
  const rest = club.squad.map((id) => world.players[id]).filter((p) => !starters.has(p.id) && isAvailable(p)).sort((a, b) => ovr(b) - ovr(a));
  const gk = rest.find((p) => p.pos === 'GL');
  const bench = gk ? [gk, ...rest.filter((p) => p !== gk)] : rest;
  club.bench = bench.slice(0, 9).map((p) => p.id);
}

export function Lineup() {
  const world = useWorld();
  const bump = useGame((s) => s.bump);
  const openPlayer = useGame((s) => s.openPlayer);
  const club = world.clubs[world.humanClubId!];
  const slots = FORMATIONS[club.tactics.formation];
  const [sel, setSel] = useState<Ref | null>(null);
  const [drag, setDrag] = useState<{ ref: Ref; x: number; y: number; label: string } | null>(null);
  const start = useRef<{ ref: Ref; x: number; y: number; label: string; moved: boolean } | null>(null);

  // garante 11 titulares válidos
  if (club.lineup.length !== 11 || club.lineup.some((id) => !world.players[id] || world.players[id].clubId !== club.id)) {
    const r = bestLineup(club.squad.map((id) => world.players[id]), club.tactics.formation);
    club.lineup = r.lineup;
    club.bench = r.bench;
  }
  const starters = new Set(club.lineup);
  const reserves = club.squad
    .map((id) => world.players[id])
    .filter((p) => !starters.has(p.id))
    .sort((a, b) => POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || ovr(b) - ovr(a));
  const tr = teamRatings(world.players, club.tactics.formation, club.lineup);

  const playerOf = (r: Ref): Player => (r.kind === 'slot' ? world.players[club.lineup[r.index]] : world.players[r.id]);

  function swap(a: Ref, b: Ref) {
    if (a.kind === 'res' && b.kind === 'res') return;
    const L = [...club.lineup];
    if (a.kind === 'slot' && b.kind === 'slot') {
      [L[a.index], L[b.index]] = [L[b.index], L[a.index]];
    } else {
      const s = a.kind === 'slot' ? a : (b as { kind: 'slot'; index: number });
      const r = a.kind === 'res' ? a : (b as { kind: 'res'; id: number });
      L[s.index] = r.id;
    }
    club.lineup = L;
    rebuildBench(world, club);
    bump();
  }

  function tap(r: Ref) {
    if (!sel) { setSel(r); return; }
    if ((sel.kind === 'slot' && r.kind === 'slot' && sel.index === r.index) || (sel.kind === 'res' && r.kind === 'res' && sel.id === r.id)) {
      setSel(null);
      return;
    }
    if (sel.kind === 'res' && r.kind === 'res') { setSel(r); return; }
    swap(sel, r);
    setSel(null);
  }

  const refAttr = (r: Ref) => (r.kind === 'slot' ? `s${r.index}` : `r${r.id}`);
  const parseRef = (s: string | undefined): Ref | null => {
    if (!s) return null;
    return s[0] === 's' ? { kind: 'slot', index: Number(s.slice(1)) } : { kind: 'res', id: Number(s.slice(1)) };
  };

  const handlers = (r: Ref, label: string) => ({
    'data-drop': refAttr(r),
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      start.current = { ref: r, x: e.clientX, y: e.clientY, label, moved: false };
      (e.target as Element).setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const st = start.current;
      if (!st) return;
      if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 10) st.moved = true;
      if (st.moved) setDrag({ ref: st.ref, x: e.clientX, y: e.clientY, label: st.label });
    },
    onPointerUp: (e: React.PointerEvent) => {
      const st = start.current;
      start.current = null;
      setDrag(null);
      if (!st) return;
      if (!st.moved) { tap(r); return; }
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-drop]') as HTMLElement | null;
      const target = parseRef(el?.dataset.drop);
      if (target) { swap(st.ref, target); setSel(null); }
    },
    onPointerCancel: () => { start.current = null; setDrag(null); },
  });

  const setFormation = (f: FormationId) => {
    club.tactics.formation = f;
    const r = bestLineup(club.squad.map((id) => world.players[id]), f);
    club.lineup = r.lineup;
    club.bench = r.bench;
    bump();
  };
  const auto = () => {
    const r = bestLineup(club.squad.map((id) => world.players[id]), club.tactics.formation);
    club.lineup = r.lineup;
    club.bench = r.bench;
    setSel(null);
    bump();
  };
  const isSel = (r: Ref) => !!sel && sel.kind === r.kind && (r.kind === 'slot' ? (sel as typeof r).index === r.index : (sel as typeof r).id === r.id);
  const lineupPlayers = club.lineup.map((id) => world.players[id]);

  return (
    <div className="content">
      <div className="page lineup-page">
        <div className="lineup-main">
          <div className="pitch">
            <div className="pitch-lines"><i className="mid" /><i className="circle" /><i className="box l" /><i className="box r" /></div>
            {slots.map((sl, i) => {
              const p = world.players[club.lineup[i]];
              if (!p) return null;
              const r: Ref = { kind: 'slot', index: i };
              const fam = familiarity(p.pos, sl.pos);
              const unavailable = !isAvailable(p);
              return (
                <div key={i} className={`chip ${isSel(r) ? 'sel' : ''} ${fam < 0.95 ? 'off-pos' : ''} ${unavailable ? 'unavail' : ''}`}
                  style={{ left: `${6 + sl.y * 0.88}%`, top: `${100 - (8 + sl.x * 0.84)}%` }} {...handlers(r, p.name)}>
                  <span className="chip-pos">{sl.pos}</span>
                  <span className="chip-ovr">{Math.round(slotRating(p, sl.pos))}</span>
                  <span className="chip-name ellipsis">{p.name.split(' ').slice(-1)[0]}</span>
                  <span className="chip-fit"><i style={{ width: `${p.fitness}%` }} /></span>
                  {unavailable && <span className="chip-x">{p.injury ? '✚' : '🟥'}</span>}
                </div>
              );
            })}
          </div>
          <div className="lineup-side">
            <div className="panel tactic-panel">
              <div className="row wrap">
                <div className="bubble labeled"><small>Gol</small>{tr.GOL}</div>
                <div className="bubble labeled"><small>Zag</small>{tr.DEF}</div>
                <div className="bubble labeled"><small>Mei</small>{tr.MEI}</div>
                <div className="bubble labeled"><small>Ata</small>{tr.ATA}</div>
                <div className="bubble labeled time"><small>Time</small>{tr.overall}</div>
              </div>
              <label className="field">
                <span>Formação</span>
                <select value={club.tactics.formation} onChange={(e) => setFormation(e.target.value as FormationId)}>
                  {FORMATION_IDS.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </label>
              <div className="field"><span>Estilo</span>
                <div className="seg">{STYLES.map(([v, l]) => <button key={v} className={club.tactics.style === v ? 'on' : ''} onClick={() => { club.tactics.style = v; bump(); }}>{l}</button>)}</div>
              </div>
              {(['pressing', 'line'] as const).map((k) => (
                <div key={k} className="field"><span>{k === 'pressing' ? 'Pressão' : 'Linha defensiva'}</span>
                  <div className="seg">{LEVELS[k].map((l, i) => <button key={l} className={club.tactics[k] === i + 1 ? 'on' : ''} onClick={() => { club.tactics[k] = (i + 1) as 1 | 2 | 3; bump(); }}>{l}</button>)}</div>
                </div>
              ))}
              {(['penaltyTaker', 'freeKickTaker', 'captain'] as const).map((k) => (
                <label key={k} className="field">
                  <span>{k === 'penaltyTaker' ? 'Pênaltis' : k === 'freeKickTaker' ? 'Faltas' : 'Capitão'}</span>
                  <select value={club.tactics[k] ?? ''} onChange={(e) => { club.tactics[k] = e.target.value ? Number(e.target.value) : undefined; bump(); }}>
                    <option value="">Automático</option>
                    {lineupPlayers.filter(Boolean).map((p) => <option key={p.id} value={p.id}>{p.name} ({ovr(p)})</option>)}
                  </select>
                </label>
              ))}
              <button className="btn green block" onClick={auto}>Escalação automática</button>
              <p className="muted hint">Arraste um jogador para outro lugar, ou toque em dois jogadores para trocar.</p>
            </div>
          </div>
        </div>

        <div className="table-wrap reserves">
          <table className="ttable">
            <tbody>
              <tr><th className="l">Reservas</th><th>IDD</th><th>NAC</th><th>POS</th><th>OVR</th><th className="hide-sm">CF</th><th>STATUS</th><th /></tr>
              {reserves.map((p) => {
                const r: Ref = { kind: 'res', id: p.id };
                return (
                  <tr key={p.id} className={`click res-row ${isSel(r) ? 'me' : ''}`} {...handlers(r, p.name)}>
                    <td className="name">{p.name}{club.bench.includes(p.id) && <span className="tag sale" title="No banco">B</span>}</td>
                    <td className="dim">{p.age}</td>
                    <td><Flag nat={p.nationality} /></td>
                    <td className="dim">{p.pos}</td>
                    <td className="strong">{ovr(p)}</td>
                    <td className="hide-sm"><Meter v={p.fitness} /></td>
                    <td><Status p={p} world={world} /></td>
                    <td><button className="btn dark small" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); openPlayer(p.id); }}>Ficha</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {sel && <div className="sel-hint">Selecionado: <b>{playerOf(sel)?.name}</b> — toque em outro jogador para trocar</div>}
        {drag && <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>{drag.label}</div>}
      </div>
    </div>
  );
}
