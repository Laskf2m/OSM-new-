// Pedaços reutilizados nas telas de jogador: camisa, barras, status.
import type { Player, World } from '../../sim/types';
import type { ReactElement } from 'react';

export function Shirt({ n, color = '#1d6fd6', trim = '#f08a1c' }: { n: number; color?: string; trim?: string }) {
  return (
    <svg className="shirt" viewBox="0 0 40 36" width={34} height={30}>
      <path d="M12 2 L4 6 L1 15 L7 17 L8 13 L8 34 L32 34 L32 13 L33 17 L39 15 L36 6 L28 2 C26 6 14 6 12 2 Z" fill={color} stroke="rgba(0,0,0,.25)" />
      <path d="M12 2 C14 6 26 6 28 2" fill="none" stroke={trim} strokeWidth={2.5} />
      <text x={20} y={26} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fff" fontFamily="'Barlow Condensed',sans-serif">{n}</text>
    </svg>
  );
}

export function Meter({ v }: { v: number }) {
  const c = v >= 75 ? '#36c42e' : v >= 50 ? '#f2c919' : '#e0343e';
  return <span className="meter"><i style={{ width: `${Math.max(4, Math.min(100, v))}%`, background: c }} /></span>;
}

export function Status({ p, world }: { p: Player; world: World }) {
  const tags: ReactElement[] = [];
  if (p.injury) tags.push(<span key="i" className="tag inj" title={p.injury.kind}>✚ {p.injury.days}d</span>);
  if (p.suspension > 0) tags.push(<span key="s" className="tag sus" title="Suspenso">🟥 {p.suspension}</span>);
  const yel = Math.max(0, ...Object.values(p.yellowAcc));
  if (yel >= 4) tags.push(<span key="y" className="tag yel" title="Pendurado (próximo amarelo suspende)">🟨 {yel}</span>);
  const club = p.clubId ? world.clubs[p.clubId] : null;
  if (club?.trainers.some((t) => t.playerId === p.id)) tags.push(<span key="t" className="tag trn" title="Em treino">▲</span>);
  return <>{tags}</>;
}

/** potencial em estrelas (estimativa, 1 a 5) */
export function Stars({ p }: { p: Player }) {
  const s = Math.max(1, Math.min(5, Math.round((p.potential - 62) / 6)));
  return <span className="stars" title="Potencial estimado">{'★'.repeat(s)}<span className="off">{'★'.repeat(5 - s)}</span></span>;
}
