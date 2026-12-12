// Analista de dados: próximo adversário (forma, setores, esquema, jogadores-chave) e números do seu time.
import { useGame, useWorld } from '../store';
import { Crest } from '../components/Crest';
import { ovr } from '../../sim/player/ratings';
import { teamRatings, type TeamRatings } from '../../sim/team/lineup';
import { lastFixtures, nextFixture, outcomeFor } from '../../sim/career/career';
import { fixtureLabel } from '../../sim/competition/cups';
import type { Club, Player, World } from '../../sim/types';
import { dateLabel, rating } from '../format';

const SECTORS: [keyof TeamRatings, string][] = [['ATA', 'Ataque'], ['MEI', 'Meio-campo'], ['DEF', 'Defesa'], ['GOL', 'Goleiro']];
const STYLE_LABEL: Record<string, string> = { ofensivo: 'ofensivo', equilibrado: 'equilibrado', defensivo: 'defensivo', 'contra-ataque': 'contra-ataque' };

function ratingsOf(world: World, c: Club): TeamRatings {
  return teamRatings(world.players, c.tactics.formation, c.lineup);
}

function avg(p: Player): number {
  return p.stats.apps ? p.stats.ratingSum / p.stats.apps : 0;
}

function goals(world: World, c: Club): { gf: number; ga: number; n: number } {
  const fs = lastFixtures(world, c.id, 10);
  let gf = 0, ga = 0;
  for (const f of fs) { gf += f.home === c.id ? f.hg! : f.ag!; ga += f.home === c.id ? f.ag! : f.hg!; }
  return { gf, ga, n: fs.length };
}

export function Analyst() {
  const world = useWorld();
  const openPlayer = useGame((s) => s.openPlayer);
  const me = world.clubs[world.humanClubId!];
  const next = nextFixture(world, me.id);
  const opp = next ? world.clubs[next.fixture.home === me.id ? next.fixture.away : next.fixture.home] : null;
  const mine = ratingsOf(world, me);
  const theirs = opp ? ratingsOf(world, opp) : null;

  const keyPlayers = (c: Club) => c.lineup.map((id) => world.players[id]).filter(Boolean)
    .sort((a, b) => ovr(b) + b.stats.goals * 0.5 + avg(b) - (ovr(a) + a.stats.goals * 0.5 + avg(a))).slice(0, 4);
  const notes: string[] = [];
  if (theirs) {
    // ataque deles contra a nossa defesa e vice-versa
    if (theirs.ATA - mine.DEF >= 3) notes.push('⚠ O ataque deles é mais forte que a nossa defesa: considere um estilo mais defensivo ou linha recuada.');
    if (mine.ATA - theirs.DEF >= 3) notes.push('✔ Nosso ataque supera a defesa deles: vale jogar no ataque.');
    if (theirs.MEI - mine.MEI >= 3) notes.push('⚠ Eles dominam o meio-campo: um esquema com mais meias (4-5-1, 3-5-2) ajuda.');
    if (mine.MEI - theirs.MEI >= 3) notes.push('✔ Nosso meio-campo é melhor: devemos ter mais a bola.');
    if (theirs.GOL - mine.GOL >= 4) notes.push('O goleiro deles é bem melhor que o nosso.');
    if (opp!.tactics.style === 'contra-ataque') notes.push('Eles gostam de contra-atacar: cuidado com a linha muito adiantada.');
    if (opp!.tactics.style === 'ofensivo') notes.push('Eles jogam no ataque e deixam espaços atrás.');
    if (notes.length === 0) notes.push('Times equilibrados: os detalhes (condição física e moral) vão decidir.');
  }
  const tired = me.lineup.map((id) => world.players[id]).filter((p) => p && p.fitness < 75);
  if (tired.length) notes.push(`Atenção: ${tired.length} titular(es) com condição abaixo de 75% (${tired.map((p) => p.name.split(' ').slice(-1)[0]).join(', ')}).`);

  const my = me.squad.map((id) => world.players[id]).filter(Boolean);
  const scorers = [...my].filter((p) => p.stats.goals > 0).sort((a, b) => b.stats.goals - a.stats.goals).slice(0, 5);
  const best = [...my].filter((p) => p.stats.apps >= 3).sort((a, b) => avg(b) - avg(a)).slice(0, 5);
  const g = goals(world, me);

  return (
    <div className="content">
      <div className="page club-page">
        <h1 className="title upper">Analista de dados</h1>
        {next && opp && theirs ? (
          <section className="panel">
            <h3 className="sub">Próximo adversário · {fixtureLabel(world, next.fixture)} · {dateLabel(world.calendar[next.dayIndex].date)} · {next.fixture.home === me.id ? 'em casa' : next.fixture.neutral ? 'campo neutro' : 'fora'}</h3>
            <div className="an-head">
              <TeamCard world={world} c={me} />
              <span className="vs-big small">VS</span>
              <TeamCard world={world} c={opp} />
            </div>
            <div className="an-sectors">
              {SECTORS.map(([k, label]) => {
                const a = mine[k], b = theirs[k];
                return (
                  <div key={k} className="an-sector">
                    <b className={a > b ? 'ok' : a < b ? 'bad' : ''}>{a}</b>
                    <div className="lstat-mid"><span>{label}</span><div className="lstat-bar"><i style={{ width: `${(a / Math.max(1, a + b)) * 100}%` }} /></div></div>
                    <b className={b > a ? 'ok' : b < a ? 'bad' : ''}>{b}</b>
                  </div>
                );
              })}
            </div>
            <div className="cols2">
              <div>
                <h3 className="sub">O que o analista diz</h3>
                {notes.map((n, i) => <p key={i}>{n}</p>)}
              </div>
              <div>
                <h3 className="sub">Jogadores-chave deles</h3>
                {keyPlayers(opp).map((p) => (
                  <button key={p.id} className="link block-line" onClick={() => openPlayer(p.id)}>
                    <b>{ovr(p)}</b> {p.name} <span className="muted">· {p.pos} · {p.stats.goals} gols · nota {rating(avg(p))}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        ) : <section className="panel"><p>Sem próximos jogos nesta temporada.</p></section>}

        <section className="panel">
          <h3 className="sub">Seu time</h3>
          <p>Últimos {g.n} jogos: <b>{g.gf}</b> gols marcados e <b>{g.ga}</b> sofridos.</p>
          <div className="cols2">
            <div>
              <h4 className="muted">Artilheiros</h4>
              {scorers.length === 0 && <p className="muted">Ninguém marcou ainda.</p>}
              {scorers.map((p) => <button key={p.id} className="link block-line" onClick={() => openPlayer(p.id)}>{p.name} <b>{p.stats.goals}</b> <span className="muted">({p.stats.assists} assist.)</span></button>)}
            </div>
            <div>
              <h4 className="muted">Melhores notas</h4>
              {best.length === 0 && <p className="muted">Poucos jogos ainda.</p>}
              {best.map((p) => <button key={p.id} className="link block-line" onClick={() => openPlayer(p.id)}>{p.name} <b>{rating(avg(p))}</b> <span className="muted">({p.stats.apps} jogos)</span></button>)}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function TeamCard({ world, c }: { world: World; c: Club }) {
  const form = lastFixtures(world, c.id, 5).map((f) => outcomeFor(f, c.id));
  return (
    <div className="an-team">
      <Crest spec={c.crest} size={56} />
      <b className="upper ellipsis">{c.name}</b>
      <span className="muted">{c.tactics.formation} · {STYLE_LABEL[c.tactics.style]}</span>
      <span className="form small">{form.map((r, i) => <b key={i} className={r}>{r}</b>)}</span>
    </div>
  );
}
