// Sala de imprensa: notícias do mundo, rumores do mercado e Time da Rodada da sua liga.
import { useState } from 'react';
import { useGame, useWorld } from '../store';
import { Flag } from '../components/Flag';
import { money } from '../format';
import { ovr } from '../../sim/player/ratings';
import type { NewsItem, Pos, World } from '../../sim/types';

type Filter = 'tudo' | 'meu' | 'resultado' | 'transferencia' | 'premio' | 'diretoria';
const FILTERS: [Filter, string][] = [['tudo', 'Tudo'], ['meu', 'Meu clube'], ['resultado', 'Competições'], ['transferencia', 'Mercado'], ['premio', 'Prêmios'], ['diretoria', 'Diretoria']];
const ICON: Record<NewsItem['kind'], string> = { resultado: '🏆', transferencia: '💱', lesao: '🩺', premio: '⭐', diretoria: '👔', geral: '📰' };

// 4-3-3: posições exatas primeiro; se faltar alguém, completa com o setor
const SLOTS: [Pos[], Pos[]][] = [
  [['GL'], ['GL']], [['ZD'], ['ZD', 'ZE', 'ZC']], [['ZC'], ['ZC', 'ZD', 'ZE']], [['ZC'], ['ZC', 'ZD', 'ZE']], [['ZE'], ['ZE', 'ZD', 'ZC']],
  [['VOL', 'MC', 'MEI'], ['VOL', 'MC', 'MEI']], [['VOL', 'MC', 'MEI'], ['VOL', 'MC', 'MEI']], [['VOL', 'MC', 'MEI'], ['VOL', 'MC', 'MEI']],
  [['PD'], ['PD', 'PE', 'AT']], [['AT'], ['AT', 'PD', 'PE']], [['PE'], ['PE', 'PD', 'AT']],
];

/** Time da Rodada (4-3-3) a partir das notas da última rodada da liga */
export function teamOfRound(world: World, leagueId: string): { round: number; team: { id: number; r: number }[] } | null {
  const rr = world.competitions[leagueId]?.roundRatings;
  if (!rr || rr.list.length === 0) return null;
  const best = new Map<number, number>();
  for (const [id, r] of rr.list) best.set(id, Math.max(best.get(id) ?? 0, r));
  const sorted = [...best.entries()].sort((a, b) => b[1] - a[1]);
  const team: { id: number; r: number }[] = [];
  const used = new Set<number>();
  for (const [exact, wide] of SLOTS) {
    const pick = (poss: Pos[]) => sorted.find(([id]) => !used.has(id) && world.players[id] && poss.includes(world.players[id].pos));
    const hit = pick(exact) ?? pick(wide);
    if (hit) { used.add(hit[0]); team.push({ id: hit[0], r: hit[1] }); }
  }
  return { round: rr.round, team };
}

export function Press() {
  const world = useWorld();
  const openPlayer = useGame((s) => s.openPlayer);
  const [filter, setFilter] = useState<Filter>('tudo');
  const human = world.humanClubId!;
  const club = world.clubs[human];
  const news = [...world.news].reverse().filter((n) => (filter === 'tudo' ? true : filter === 'meu' ? n.clubIds?.includes(human) : n.kind === filter)).slice(0, 60);
  const tor = club.leagueId ? teamOfRound(world, club.leagueId) : null;
  const star = tor ? [...tor.team].sort((a, b) => b.r - a.r)[0] : null;
  const bigDeals = world.market.history.filter((t) => t.season === world.season).sort((a, b) => b.fee - a.fee).slice(0, 6);
  // rumores: maiores propostas entre clubes da CPU ainda sem resposta
  const rumors = world.market.offers
    .filter((o) => o.status === 'pendente' && o.from !== human && o.to !== human && world.players[o.playerId])
    .sort((a, b) => b.amount - a.amount).slice(0, 5);
  return (
    <div className="content">
      <div className="page club-page">
        <h1 className="title upper">Sala de imprensa</h1>
        <div className="press-grid">
          <section className="panel">
            <div className="comp-chips">
              {FILTERS.map(([f, label]) => <button key={f} className={`chip-btn ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>{label}</button>)}
            </div>
            {news.length === 0 && <p className="muted">Nenhuma notícia.</p>}
            <div className="news-list">
              {news.map((n, i) => (
                <p key={i} className={n.clubIds?.includes(human) ? 'mine' : ''}><span className="news-ico">{ICON[n.kind]}</span>{n.text}</p>
              ))}
            </div>
          </section>
          <div className="press-side">
            <section className="panel">
              <h3 className="sub">Time da Rodada {tor ? `· ${tor.round}ª rodada` : ''}</h3>
              {!tor ? <p className="muted">Aparece depois da primeira rodada da sua liga.</p> : (
                <>
                  {star && world.players[star.id] && <p>⭐ Craque da rodada: <button className="link" onClick={() => openPlayer(star.id)}><b>{world.players[star.id].name}</b></button> (nota {star.r.toFixed(1)})</p>}
                  <div className="tor">
                    {tor.team.map(({ id, r }) => {
                      const p = world.players[id];
                      if (!p) return null;
                      const c = p.clubId ? world.clubs[p.clubId] : null;
                      return (
                        <button key={id} className={`toy ${p.clubId === human ? 'mine' : ''}`} onClick={() => openPlayer(id)}>
                          <b>{p.pos}</b> <Flag nat={p.nationality} size={16} /> <span className="ellipsis grow">{p.name}</span>
                          <small className="muted">{c?.short}</small> <b className="gold">{r.toFixed(1)}</b>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
            <section className="panel">
              <h3 className="sub">Rumores do mercado</h3>
              {rumors.length === 0 && <p className="muted">Mercado calmo por enquanto.</p>}
              {rumors.map((o) => {
                const p = world.players[o.playerId];
                return (
                  <p key={o.id}>🗣 <b>{world.clubs[o.from]?.name}</b> estaria oferecendo {money(o.amount)} por{' '}
                    <button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button> ({ovr(p)}, {world.clubs[o.to]?.name}).</p>
                );
              })}
            </section>
            <section className="panel">
              <h3 className="sub">Grandes transferências da temporada</h3>
              {bigDeals.length === 0 && <p className="muted">Nenhuma ainda.</p>}
              {bigDeals.map((t, i) => (
                <p key={i}>💱 <b>{t.name}</b> ({t.ovr}): {t.from ? world.clubs[t.from]?.name : 'sem clube'} → {world.clubs[t.to]?.name} · <b className="gold">{money(t.fee)}</b></p>
              ))}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
