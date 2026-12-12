// Calendário: todos os jogos do seu clube na temporada (competição, adversário, mando e resultado).
import { useEffect, useRef } from 'react';
import { useWorld } from '../store';
import { Crest } from '../components/Crest';
import { fixtureLabel } from '../../sim/competition/cups';
import { outcomeFor } from '../../sim/career/career';
import type { Fixture } from '../../sim/types';
import { dateLabel, seasonLabel } from '../format';

export function Calendar() {
  const world = useWorld();
  const human = world.humanClubId!;
  const nextRef = useRef<HTMLDivElement>(null);
  const mine: { f: Fixture; day: number }[] = [];
  world.calendar.forEach((gd, day) => {
    for (const id of gd.fixtureIds) {
      const f = world.fixtures[id];
      if (f.home === human || f.away === human) mine.push({ f, day });
    }
  });
  const nextIdx = mine.findIndex((x) => !x.f.played);
  const played = mine.filter((x) => x.f.played);
  const count = { V: 0, E: 0, D: 0 };
  for (const x of played) count[outcomeFor(x.f, human)]++;
  useEffect(() => { nextRef.current?.scrollIntoView({ block: 'center' }); }, []);
  return (
    <div className="content">
      <div className="page club-page">
        <h1 className="title upper">Calendário {seasonLabel(world.season)}</h1>
        <p className="muted">{mine.length} jogos na temporada · {played.length} jogados: <b className="ok">{count.V}V</b> <b>{count.E}E</b> <b className="bad">{count.D}D</b></p>
        <div className="panel cal-list">
          {mine.length === 0 && <p className="muted">Nenhum jogo marcado.</p>}
          {mine.map(({ f, day }, i) => {
            const home = f.home === human;
            const opp = world.clubs[home ? f.away : f.home];
            const res = f.played ? outcomeFor(f, human) : null;
            const score = f.played ? `${home ? f.hg : f.ag} – ${home ? f.ag : f.hg}` : '';
            return (
              <div key={f.id} ref={i === nextIdx ? nextRef : undefined} className={`cal-row ${i === nextIdx ? 'next' : ''} ${f.played ? '' : 'future'}`}>
                <span className="cal-date">{dateLabel(world.calendar[day].date, true)}</span>
                <span className="cal-comp muted ellipsis">{fixtureLabel(world, f)}</span>
                <span className="cal-ha">{f.neutral ? 'N' : home ? 'C' : 'F'}</span>
                <Crest spec={opp.crest} size={24} initials={false} />
                <span className="cal-opp ellipsis upper">{opp.name}</span>
                <span className="cal-score">{score}{f.played && f.hp !== undefined && <small className="muted"> pên</small>}</span>
                {res ? <span className={`form small`}><b className={res}>{res}</b></span> : <span className="cal-next">{i === nextIdx ? 'próximo' : ''}</span>}
              </div>
            );
          })}
        </div>
        <p className="muted small-line">C = em casa · F = fora · N = campo neutro. Jogos de copa novos aparecem quando a fase é sorteada.</p>
      </div>
    </div>
  );
}
