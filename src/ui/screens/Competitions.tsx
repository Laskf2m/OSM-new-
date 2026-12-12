import { useMemo, useState } from 'react';
import { useGame, useWorld } from '../store';
import { Crest } from '../components/Crest';
import { Flag } from '../components/Flag';
import { sortTable } from '../../sim/competition/league';
import type { Competition, World } from '../../sim/types';
import { dateLabel } from '../format';

type Tab = 'tabela' | 'artilharia' | 'jogos';

function currentRound(world: World, comp: Competition): number {
  let maxRound = 1;
  for (const id of comp.fixtureIds) {
    const f = world.fixtures[id];
    maxRound = Math.max(maxRound, f.round);
  }
  for (let r = 1; r <= maxRound; r++) {
    if (comp.fixtureIds.some((id) => world.fixtures[id].round === r && !world.fixtures[id].played)) return r;
  }
  return maxRound;
}

export function Competitions() {
  const world = useWorld();
  const compId = useGame((s) => s.compId);
  const setComp = useGame((s) => s.setComp);
  const openPlayer = useGame((s) => s.openPlayer);
  const human = world.clubs[world.humanClubId!];
  const leagueComps = world.leagues.map((l) => world.competitions[l.id]).filter(Boolean);
  const comp = world.competitions[compId ?? ''] ?? world.competitions[human.leagueId ?? ""] ?? leagueComps[0];
  const [tab, setTab] = useState<Tab>('tabela');
  const [round, setRound] = useState<number | null>(null);
  const table = useMemo(() => sortTable(comp, world.fixtures), [comp, world.fixtures, world.day]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = table.length;
  const maxRound = Math.max(...comp.fixtureIds.map((id) => world.fixtures[id].round));
  const shownRound = round ?? currentRound(world, comp);

  const scorers = Object.entries(comp.scorers).sort((a, b) => b[1] - a[1]).slice(0, 25);
  const assists = Object.entries(comp.assists).sort((a, b) => b[1] - a[1]).slice(0, 10);

  return (
    <div className="content">
      <div className="tabs">
        {leagueComps.map((c) => (
          <button key={c.id} className={c.id === comp.id ? 'on' : ''} onClick={() => { setComp(c.id); setRound(null); }}>{c.name}</button>
        ))}
      </div>
      <div className="page">
        <div className="seg big-seg">
          {(['tabela', 'artilharia', 'jogos'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'tabela' ? 'Classificação' : t === 'artilharia' ? 'Artilharia' : 'Jogos'}</button>
          ))}
        </div>

        {tab === 'tabela' && (
          <div className="table-wrap">
            <div className="table-scroll">
              <table className="ttable standings">
                <tbody>
                  <tr><th>#</th><th className="l" colSpan={2}>Clube</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th className="hide-sm">GP</th><th className="hide-sm">GC</th><th>SG</th><th className="hide-sm">Últimos</th></tr>
                  {table.map((r, i) => {
                    const c = world.clubs[r.club];
                    const zone = i < 4 ? 'zone-top' : i >= n - 3 ? 'zone-bottom' : '';
                    return (
                      <tr key={r.club} className={`${r.club === human.id ? 'me' : ''} ${zone}`}>
                        <td className="strong pos-cell">{i + 1}</td>
                        <td style={{ width: 34 }}><Crest spec={c.crest} size={26} initials={false} /></td>
                        <td className="name ellipsis">{c.name}</td>
                        <td className="strong">{r.pts}</td>
                        <td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td>
                        <td className="hide-sm">{r.gf}</td><td className="hide-sm">{r.ga}</td>
                        <td>{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</td>
                        <td className="hide-sm"><span className="form small">{r.form.slice(-5).map((x, k) => <b key={k} className={x}>{x}</b>)}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'artilharia' && (
          <div className="two-cols">
            <div className="table-wrap">
              <table className="ttable">
                <tbody>
                  <tr><th>#</th><th className="l">Artilheiros</th><th className="l hide-sm">Clube</th><th>Gols</th></tr>
                  {scorers.length === 0 && <tr><td colSpan={4} className="dim">Nenhum gol ainda.</td></tr>}
                  {scorers.map(([id, g], i) => {
                    const p = world.players[Number(id)];
                    const c = p?.clubId ? world.clubs[p.clubId] : null;
                    return (
                      <tr key={id} className={`click ${p?.clubId === human.id ? 'me' : ''}`} onClick={() => p && openPlayer(p.id)}>
                        <td>{i + 1}</td>
                        <td className="name">{p ? <><Flag nat={p.nationality} size={18} /> {p.name}</> : 'Aposentado'}</td>
                        <td className="l dim hide-sm">{c?.name ?? '—'}</td>
                        <td className="strong">{g}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="table-wrap">
              <table className="ttable">
                <tbody>
                  <tr><th>#</th><th className="l">Assistências</th><th>A</th></tr>
                  {assists.map(([id, a], i) => {
                    const p = world.players[Number(id)];
                    return (
                      <tr key={id} className="click" onClick={() => p && openPlayer(p.id)}>
                        <td>{i + 1}</td><td className="name">{p?.name ?? '—'}</td><td className="strong">{a}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'jogos' && (
          <>
            <div className="round-nav">
              <button className="btn dark small" disabled={shownRound <= 1} onClick={() => setRound(shownRound - 1)}>‹</button>
              <b className="upper">Rodada {shownRound} de {maxRound}</b>
              <button className="btn dark small" disabled={shownRound >= maxRound} onClick={() => setRound(shownRound + 1)}>›</button>
            </div>
            <div className="fixtures panel">
              {comp.fixtureIds.map((id) => world.fixtures[id]).filter((f) => f.round === shownRound).map((f) => {
                const h = world.clubs[f.home], a = world.clubs[f.away];
                const mine = f.home === human.id || f.away === human.id;
                return (
                  <div key={f.id} className={`fx ${mine ? 'mine' : ''}`}>
                    <span className="fx-date muted">{dateLabel(world.calendar[f.day]?.date ?? '')}</span>
                    <span className="team right ellipsis upper">{h.name}</span>
                    <Crest spec={h.crest} size={26} initials={false} />
                    <span className="score">{f.played ? `${f.hg} – ${f.ag}` : 'x'}</span>
                    <Crest spec={a.crest} size={26} initials={false} />
                    <span className="team ellipsis upper">{a.name}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
