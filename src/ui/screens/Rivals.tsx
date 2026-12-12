// Rivais: os outros managers da sua liga (estilo, dureza nas negociações e seus confrontos na temporada).
import { useWorld } from '../store';
import { Avatar } from '../components/Avatar';
import { Crest } from '../components/Crest';
import { Flag } from '../components/Flag';
import { sortTable } from '../../sim/competition/league';
import { outcomeFor } from '../../sim/career/career';
import type { Personality } from '../../sim/types';

const PERSONALITY: Record<Personality, string> = {
  formador: 'Formador (aposta na base)', gastador: 'Gastador (compra muito)', defensivo: 'Retranqueiro',
  ofensivo: 'Ofensivo', equilibrado: 'Equilibrado',
};

export function Rivals() {
  const world = useWorld();
  const human = world.humanClubId!;
  const club = world.clubs[human];
  const comp = club.leagueId ? world.competitions[club.leagueId] : null;
  const table = comp ? sortTable(comp, world.fixtures) : [];
  // meus jogos da temporada contra cada clube
  const vs = new Map<string, ('V' | 'E' | 'D')[]>();
  for (const f of Object.values(world.fixtures)) {
    if (!f.played || (f.home !== human && f.away !== human)) continue;
    const other = f.home === human ? f.away : f.home;
    vs.set(other, [...(vs.get(other) ?? []), outcomeFor(f, human)]);
  }
  return (
    <div className="content">
      <div className="page club-page">
        <h1 className="title upper">Rivais · {comp?.name}</h1>
        <div className="rivals">
          {table.map((r, i) => {
            const c = world.clubs[r.club];
            const m = world.managers[c.managerId];
            const tough = m.toughness >= 0.66 ? 'duro' : m.toughness >= 0.33 ? 'normal' : 'flexível';
            const res = vs.get(c.id) ?? [];
            return (
              <div key={c.id} className={`panel rival ${c.id === human ? 'mine' : ''}`}>
                <b className="rival-pos">{i + 1}º</b>
                <Avatar seed={m.avatarSeed} size={44} />
                <span className="grow">
                  <b className={m.human ? 'gold' : ''}>{m.name}</b> <Flag nat={m.nationality} size={16} /><br />
                  <small className="muted">{m.human ? 'Você' : `${PERSONALITY[m.personality]} · negociação ${tough}`}</small>
                </span>
                <Crest spec={c.crest} size={30} initials={false} />
                <span className="rival-club ellipsis">{c.name}</span>
                {c.id !== human && <span className="form small">{res.length ? res.map((x, k) => <b key={k} className={x}>{x}</b>) : <small className="muted">sem jogos</small>}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
