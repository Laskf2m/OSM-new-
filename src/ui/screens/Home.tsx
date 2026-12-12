import { useGame, useWorld } from '../store';
import { Crest } from '../components/Crest';
import { Avatar } from '../components/Avatar';
import { Flag } from '../components/Flag';
import {
  fixtureToday, nextFixture, lastFixtures, outcomeFor, leaguePosition, leagueCompOf, matchNumber, boardObjective,
} from '../../sim/career/career';
import { sortTable } from '../../sim/competition/league';
import { fixtureLabel } from '../../sim/competition/cups';
import { activeSponsor } from '../../sim/career/club';
import { teamRatings } from '../../sim/team/lineup';
import { refereeOf, isSeasonOver } from '../../sim/world';
import { isAvailable } from '../../sim/player/ratings';
import type { Club, World } from '../../sim/types';
import { marketAlerts } from './Market';
import { myListings } from '../../sim/career/transfers';
import { HUMAN_SELL_SLOTS } from '../../sim/market/market';
import { dateLabel, seasonLabel } from '../format';

function teamOvr(world: World, club: Club): number {
  return Math.round(teamRatings(world.players, club.tactics.formation, club.lineup).overall);
}

function Side({ world, club, align }: { world: World; club: Club; align: 'left' | 'right' }) {
  const mgr = world.managers[club.managerId];
  const form = lastFixtures(world, club.id, 5).map((f) => outcomeFor(f, club.id));
  return (
    <div className={`vs-side ${align}`}>
      <div className="vs-top">
        <Crest spec={club.crest} size={96} />
        <div className="bubble big">{teamOvr(world, club)}</div>
      </div>
      <div className="vs-name upper ellipsis">{club.name}</div>
      <div className="vs-mgr">
        <Flag nat={mgr.nationality} size={24} />
        <span className={mgr.human ? 'gold' : 'cyan'}>{mgr.name}</span>
        <Avatar seed={mgr.avatarSeed} size={30} />
      </div>
      <div className="form">{form.map((r, i) => <b key={i} className={r}>{r}</b>)}</div>
    </div>
  );
}

function Referee({ level }: { level: number }) {
  return (
    <div className="referee" title={`Rigor do árbitro: ${level} de 5`}>
      <span className="thermo"><i style={{ height: `${level * 20}%`, background: level >= 4 ? '#e0343e' : level >= 3 ? '#f2c919' : '#36c42e' }} /></span>
      <span>Árbitro</span>
    </div>
  );
}

export function Home() {
  const world = useWorld();
  const g = useGame();
  const human = world.clubs[world.humanClubId!];
  const over = isSeasonOver(world);
  const today = fixtureToday(world, human.id);
  const next = nextFixture(world, human.id);
  const comp = leagueCompOf(world, human.id);
  const pos = leaguePosition(world, human.id);
  const objective = boardObjective(world, human.id);
  const alerts = marketAlerts(world);
  const conf = world.career?.board?.confidence ?? 60;
  const trainingCount = human.trainers.filter((t) => t.playerId !== null).length;
  const training = `${trainingCount}/${human.trainers.length} professores · ${world.career?.autoTraining ? 'auxiliar escolhe' : 'você escolhe'}`;
  const unavailable = human.lineup.filter((id) => world.players[id] && !isAvailable(world.players[id])).length;

  // mini tabela: eu e os vizinhos
  const table = comp ? sortTable(comp, world.fixtures) : [];
  const myIdx = table.findIndex((r) => r.club === human.id);
  const from = Math.max(0, Math.min(table.length - 3, myIdx - 1));
  const mini = table.slice(from, from + 3);

  const f = next?.fixture;
  const opp = f ? world.clubs[f.home === human.id ? f.away : f.home] : null;
  const home = f ? world.clubs[f.home] : null;
  const away = f ? world.clubs[f.away] : null;
  const firstLeg = f?.leg === 2 && f.tie !== undefined ? world.fixtures[world.competitions[f.comp]?.ties?.[f.tie]?.fixtureIds[0] ?? ''] : undefined;
  const busy = !!g.busy || !!g.live;
  const news = world.news.filter((n) => n.clubIds?.includes(human.id)).slice(-3).reverse();

  return (
    <div className="content">
      <div className="page home">
        {over ? (
          <section className="panel season-over">
            <h2 className="upper">Temporada {seasonLabel(world.season)} encerrada</h2>
            <p>Você terminou em <b className="gold">{pos}º</b> lugar (objetivo da diretoria: {objective}º).</p>
            {comp && table[0] && <p>Campeão: <b>{world.clubs[table[0].club].name}</b></p>}
            <button className="btn green" onClick={g.nextSeason}>Começar temporada {seasonLabel(world.season + 1)}</button>
          </section>
        ) : f && home && away && opp ? (
          <section className="vs">
            <Side world={world} club={home} align="left" />
            <div className="vs-center">
              <div className="match-tag">Partida {matchNumber(world, human.id)}</div>
              <div className="vs-label">{today ? 'Hoje' : 'Próxima partida'}</div>
              <button className="vs-date link-plain" onClick={() => g.go('calendar')} title="Ver calendário">{dateLabel(world.calendar[next!.dayIndex].date, true)} 📅</button>
              <div className="vs-comp muted">{fixtureLabel(world, f)}</div>
              {firstLeg?.played && <div className="vs-comp muted">Ida: {world.clubs[firstLeg.home].short} {firstLeg.hg}–{firstLeg.ag} {world.clubs[firstLeg.away].short}</div>}
              <div className="vs-big">VS</div>
              <Referee level={refereeOf(world, f)} />
            </div>
            <Side world={world} club={away} align="right" />
          </section>
        ) : (
          <section className="panel"><p>Sem partidas restantes.</p></section>
        )}

        {!over && (
          <section className="actions panel">
            {today ? (
              <>
                <button className="btn green big-btn" disabled={busy} onClick={g.startLive}>▶ Assistir ao vivo</button>
                <button className="btn big-btn" disabled={busy} onClick={g.playToday}>⚡ Resultado instantâneo</button>
              </>
            ) : (
              <>
                <button className="btn green big-btn" disabled={busy} onClick={g.playToday}>Avançar dia</button>
                <button className="btn big-btn" disabled={busy} onClick={g.advanceUntilMyMatch}>Até minha partida</button>
              </>
            )}
            <button className="btn dark" disabled={busy} onClick={g.advanceWeek}>Avançar 1 semana</button>
            <button className="btn dark" disabled={busy} onClick={() => { if (confirm('Simular todos os jogos até o fim da temporada?')) void g.simulateSeason(); }}>Fim da temporada</button>
          </section>
        )}
        {!over && !activeSponsor(world) && (
          <p className="warn">💼 Você está sem patrocinador master. <button className="link" onClick={() => g.go('sponsors')}>Ver propostas</button></p>
        )}
        {!over && conf < 30 && (
          <p className="warn">😟 A diretoria está insatisfeita (confiança {Math.round(conf)}%). <button className="link" onClick={() => g.go('board')}>Ver diretoria</button></p>
        )}
        {!over && today && unavailable > 0 && (
          <p className="warn">⚠ {unavailable} titular(es) lesionado(s) ou suspenso(s): a escalação será ajustada automaticamente. <button className="link" onClick={() => g.go('lineup')}>Ver escalação</button></p>
        )}

        <section className="home-cards">
          <button className="panel card-btn home-card" onClick={() => g.go('lineup')}>
            <span className="card-icon">📋</span>
            <span className="card-title upper">Escalação</span>
            <span className="muted">{human.tactics.formation} · {human.tactics.style}</span>
          </button>
          <button className="panel card-btn home-card" onClick={() => g.go('training')}>
            <span className="card-icon">🔺</span>
            <span className="card-title upper">Treino do time</span>
            <span className="muted">{training}</span>
          </button>
          <button className="panel card-btn home-card" onClick={() => g.openMarket(alerts ? 'negociacoes' : 'vender')}>
            {alerts > 0 && <span className="badge">{alerts}</span>}
            <span className="card-icon">💱</span>
            <span className="card-title upper">{alerts ? 'Negociações' : 'Vender jogadores'}</span>
            <span className="muted">{alerts ? `${alerts} proposta(s) esperando você` : `${myListings(world).length}/${HUMAN_SELL_SLOTS} à venda`}</span>
          </button>
          <button className="panel card-btn home-card mini-table" onClick={() => g.go('competitions')}>
            {mini.map((r) => {
              const c = world.clubs[r.club];
              return (
                <span key={r.club} className={`mini-row ${r.club === human.id ? 'me' : ''}`}>
                  <b>{table.indexOf(r) + 1}</b>
                  <Crest spec={c.crest} size={24} initials={false} />
                  <span className="grow ellipsis upper">{c.name}</span>
                  <b>{r.pts}</b>
                </span>
              );
            })}
          </button>
        </section>

        {news.length > 0 && (
          <section className="panel news">
            <h3>Notícias</h3>
            {news.map((n, i) => <p key={i}>{n.text}</p>)}
          </section>
        )}
      </div>
    </div>
  );
}
