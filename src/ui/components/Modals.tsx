import { useEffect } from 'react';
import { useGame } from '../store';
import * as sfx from '../sound';
import { outcomeFor } from '../../sim/career/career';
import { Crest } from './Crest';
import type { World } from '../../sim/types';
import type { MatchResult } from '../../sim/match/engine';
import { money, seasonLabel } from '../format';
import { ovr } from '../../sim/player/ratings';
import { Awards } from '../screens/Competitions';
import { ClubOffer } from '../screens/Club';

export function BusyOverlay() {
  const busy = useGame((s) => s.busy);
  if (!busy) return null;
  return (
    <div className="busy">
      <div className="box">
        <h2>{busy.label}…</h2>
        <div className="progress"><i style={{ width: `${Math.round((busy.done / busy.total) * 100)}%` }} /></div>
        <p className="muted">{busy.done} de {busy.total} dias de jogo</p>
      </div>
    </div>
  );
}

function scorers(world: World, res: MatchResult, side: 0 | 1): string {
  const goals = res.events.filter((e) => (e.k === 'goal' || e.k === 'penalty') && e.s === side);
  return goals.map((e) => `${world.players[e.p!]?.name.split(' ').slice(-1)[0] ?? '?'} ${e.m}'${e.k === 'penalty' ? ' (p)' : ''}`).join(', ');
}

export function ScoreLine({ world, fixtureId, res, big }: { world: World; fixtureId: string; res?: MatchResult; big?: boolean }) {
  const f = world.fixtures[fixtureId];
  const h = world.clubs[f.home], a = world.clubs[f.away];
  const human = world.humanClubId;
  return (
    <div className={`score-line ${big ? 'big' : ''} ${f.home === human || f.away === human ? 'mine' : ''}`}>
      <span className="team right ellipsis upper">{h.name}</span>
      <Crest spec={h.crest} size={big ? 44 : 24} initials={false} />
      <span className="score">{f.hg} – {f.ag}{f.hp !== undefined ? <small> ({f.hp}–{f.ap} pên.)</small> : null}</span>
      <Crest spec={a.crest} size={big ? 44 : 24} initials={false} />
      <span className="team ellipsis upper">{a.name}</span>
      {big && res && (
        <div className="scorers"><span>{scorers(world, res, 0)}</span><span>{scorers(world, res, 1)}</span></div>
      )}
    </div>
  );
}

export function ReportModal() {
  const report = useGame((s) => s.report);
  const world = useGame((s) => s.world);
  const close = useGame((s) => s.closeReport);
  const openPlayer = useGame((s) => s.openPlayer);
  // som do resultado (no ao vivo o som já tocou no apito final)
  useEffect(() => {
    if (!report || !world || report.title === 'Fim de jogo' || report.myResults.length !== 1) return;
    const f = world.fixtures[report.myResults[0].fixtureId];
    sfx.result(outcomeFor(f, world.humanClubId!));
  }, [report]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!report || !world) return null;
  const human = world.humanClubId;
  const single = report.myResults.length === 1 && report.days === 1;
  const motm = single ? world.players[report.myResults[0].result.motm] : null;
  // notícias de transferência já aparecem na lista de transferências
  const news = report.news.filter((n) => !(n.kind === 'transferencia' && report.transfers.some((t) => n.text.startsWith(`${t.name} (`))));
  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{report.myResults.length ? (single ? 'Resultado' : `Seus jogos (${report.myResults.length})`) : report.title}</h2>
          <button className="close-x" onClick={close}>✕</button>
        </div>
        {report.myResults.length === 0 && <p className="muted">{report.days} dia(s) de jogo sem partida do seu time.</p>}
        {report.myResults.map((r) => <ScoreLine key={r.fixtureId} world={world} fixtureId={r.fixtureId} res={r.result} big={single} />)}
        {motm && (
          <p className="motm">⭐ Craque da partida: <button className="link" onClick={() => openPlayer(motm.id)}>{motm.name}</button></p>
        )}
        {single && report.leagueToday.length > 1 && (
          <>
            <h3 className="sub">Outros jogos · {world.competitions[world.fixtures[report.leagueToday[0]].comp]?.name}</h3>
            <div className="results-grid">
              {report.leagueToday.filter((id) => { const f = world.fixtures[id]; return f.home !== human && f.away !== human; })
                .map((id) => <ScoreLine key={id} world={world} fixtureId={id} />)}
            </div>
          </>
        )}
        <TrainingAndOffers world={world} gains={report.trainingGains} offers={report.newOffers} />
        {report.transfers.length > 0 && (
          <>
            <h3 className="sub">Transferências do seu clube</h3>
            {report.transfers.map((t, i) => <p key={i}>{t.name}: {t.from ? world.clubs[t.from]?.name : 'sem clube'} → {world.clubs[t.to]?.name} ({money(t.fee)})</p>)}
          </>
        )}
        {news.length > 0 && (
          <>
            <h3 className="sub">Notícias</h3>
            {news.slice(-8).map((n, i) => <p key={i}>{n.text}</p>)}
          </>
        )}
        {report.seasonOver && <p className="gold">A temporada terminou! Veja o resumo na tela inicial.</p>}
        <div className="modal-foot"><button className="btn green" onClick={close}>Continuar</button></div>
      </div>
    </div>
  );
}

export function SeasonReportModal() {
  const rep = useGame((s) => s.seasonReport);
  const world = useGame((s) => s.world);
  const close = useGame((s) => s.closeSeasonReport);
  const openPlayer = useGame((s) => s.openPlayer);
  if (!rep || !world) return null;
  const a = rep.end.archive;
  // ligas primeiro, depois copas e continentais
  const order = (id: string) => (world.leagues.some((l) => l.id === id) ? 0 : id.includes('-') ? 1 : 2);
  const champs = Object.entries(a.champions).filter(([, c]) => world.clubs[c]).sort((x, y) => order(x[0]) - order(y[0]));
  const myTrophies = (world.career?.trophies ?? []).filter((t) => t.season === rep.season);
  const stars = rep.end.retired.filter((r) => r.ovr >= 82).slice(0, 8);
  const ok = rep.position <= rep.objective;
  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Resumo da temporada {seasonLabel(rep.season)}</h2>
          <button className="close-x" onClick={close}>✕</button>
        </div>
        <p className="big-line">Você terminou em <b className="gold">{rep.position}º</b> · objetivo {rep.objective}º — {ok ? <b className="ok">objetivo cumprido!</b> : <b className="bad">abaixo do objetivo</b>}</p>
        {myTrophies.length > 0 && (
          <div className="trophy-list my-trophies">
            {myTrophies.map((t, i) => <span key={i} className="trophy-chip">🏆 {t.name}</span>)}
          </div>
        )}
        <h3 className="sub">Campeões</h3>
        <div className="champs">
          {champs.map(([comp, clubId]) => {
            const c = world.clubs[clubId];
            const name = a.names?.[comp] ?? world.leagues.find((l) => l.id === comp)?.name ?? comp;
            return (
              <div key={comp} className={`champ ${clubId === world.humanClubId ? 'mine' : ''}`}><Crest spec={c.crest} size={30} initials={false} /><span><small className="muted">{name}</small><br />{c.name}</span></div>
            );
          })}
        </div>
        {a.awards && <Awards world={world} a={a} onOpen={(id) => { close(); openPlayer(id); }} />}
        {stars.length > 0 && (
          <>
            <h3 className="sub">Aposentadorias</h3>
            <p>{stars.map((r) => `${r.name} (${r.age} anos)`).join(', ')}</p>
          </>
        )}
        {rep.credits > 0 && <p className="ok">Você ganhou {rep.credits} créditos de treino pela temporada!</p>}
        {rep.career && (
          <p>
            👔 Confiança da diretoria: <b className={rep.career.confidence >= 45 ? 'ok' : rep.career.confidence >= 25 ? 'gold' : 'bad'}>{Math.round(rep.career.confidence)}%</b>
            {rep.career.xp > 0 && <> · ⭐ +{rep.career.xp} XP</>}
            {rep.career.sponsorBonus > 0 && <> · 💼 bônus do patrocinador: {money(rep.career.sponsorBonus)}</>}
          </p>
        )}
        {rep.career?.fired && <p className="bad big-line">A diretoria decidiu te demitir. Escolha seu novo clube a seguir.</p>}
        <p className="muted">{rep.end.youth} jovens subiram das categorias de base pelo mundo. O mercado continua aberto.</p>
        <div className="modal-foot"><button className="btn green" onClick={close}>Vamos lá!</button></div>
      </div>
    </div>
  );
}

function TrainingAndOffers({ world, gains, offers }: { world: World; gains: Record<number, number>; offers: number }) {
  const openMarket = useGame((s) => s.openMarket);
  const closeReport = useGame((s) => s.closeReport);
  const list = Object.entries(gains).map(([id, n]) => ({ p: world.players[+id], n })).filter((x) => x.p);
  if (list.length === 0 && offers === 0) return null;
  return (
    <>
      {list.length > 0 && (
        <>
          <h3 className="sub">Treino</h3>
          <p>{list.map(({ p, n }) => `${p.name} +${n} (agora ${ovr(p)})`).join(' · ')}</p>
        </>
      )}
      {offers > 0 && (
        <p className="cyan">💱 {offers} nova(s) proposta(s) pelos seus jogadores. <button className="link" onClick={() => { closeReport(); openMarket('negociacoes'); }}>Ver negociações</button></p>
      )}
    </>
  );
}

/** demitido: o humano escolhe um novo clube (bloqueia o jogo até escolher) */
export function JobOffersModal() {
  useGame((s) => s.rev);
  const world = useGame((s) => s.world);
  const seasonReport = useGame((s) => s.seasonReport);
  const takeJob = useGame((s) => s.takeJob);
  const fired = world?.career?.board?.fired;
  if (!world || !fired || seasonReport) return null;
  const old = world.clubs[fired.fromClub];
  return (
    <div className="modal-backdrop">
      <div className="modal small-modal job-modal">
        <div className="modal-head"><h2>Você foi demitido</h2></div>
        <p>A diretoria do <b>{old.name}</b> perdeu a confiança no seu trabalho. Mas o mercado de técnicos está aquecido: escolha seu novo clube. Seus créditos, nível e títulos continuam com você.</p>
        <div className="job-list">
          {fired.offers.map((id) => <ClubOffer key={id} clubId={id} onPick={() => takeJob(id)} />)}
        </div>
      </div>
    </div>
  );
}

