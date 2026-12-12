// Competições: ligas, copas nacionais, continentais (fase de liga, grupos, mata-mata) e histórico de campeões.
import { useMemo, useState } from 'react';
import { useGame, useWorld } from '../store';
import { Crest } from '../components/Crest';
import { Flag } from '../components/Flag';
import { sortTable } from '../../sim/competition/league';
import { groupAsCompetition, tieAggregate } from '../../sim/competition/format';
import type { AwardEntry, Competition, Fixture, SeasonArchive, StandingRow, Tie, World } from '../../sim/types';
import { dateLabel, seasonLabel } from '../format';

type Category = 'ligas' | 'copas' | 'continentais' | 'historico';
type View = 'tabela' | 'liga' | 'grupos' | 'mata' | 'artilharia' | 'jogos';

const CATS: [Category, string][] = [['ligas', 'Ligas'], ['copas', 'Copas'], ['continentais', 'Continentais'], ['historico', 'Campeões']];
const CONT_ORDER = ['UCL', 'LIB', 'SULA', 'MUNDIAL'];

function categoryOf(comp: Competition): Category {
  if (comp.kind === 'league') return 'ligas';
  return comp.format === 'copa' ? 'copas' : 'continentais';
}

function compsOf(world: World, cat: Category): Competition[] {
  if (cat === 'ligas') return world.leagues.map((l) => world.competitions[l.id]).filter(Boolean);
  if (cat === 'copas') {
    return world.leagues.flatMap((l) => [world.competitions[`COPA-${l.id}`], world.competitions[`CLIGA-${l.id}`]]).filter(Boolean);
  }
  if (cat === 'continentais') return CONT_ORDER.map((id) => world.competitions[id]).filter(Boolean);
  return [];
}

function viewsOf(comp: Competition): [View, string][] {
  if (comp.kind === 'league') return [['tabela', 'Classificação'], ['artilharia', 'Artilharia'], ['jogos', 'Jogos']];
  const out: [View, string][] = [];
  if (comp.stages?.some((s) => s.kind === 'liga')) out.push(['liga', 'Fase de liga']);
  if (comp.stages?.some((s) => s.kind === 'grupos')) out.push(['grupos', 'Grupos']);
  out.push(['mata', 'Mata-mata'], ['artilharia', 'Artilharia'], ['jogos', 'Jogos']);
  return out;
}

export function Competitions() {
  const world = useWorld();
  const compId = useGame((s) => s.compId);
  const setComp = useGame((s) => s.setComp);
  const human = world.clubs[world.humanClubId!];
  const comp = world.competitions[compId ?? ''] ?? world.competitions[human.leagueId ?? ''] ?? compsOf(world, 'ligas')[0];
  const [cat, setCat] = useState<Category>(categoryOf(comp));
  const [view, setView] = useState<View | null>(null);
  const list = compsOf(world, cat);
  const views = viewsOf(comp);
  const shownView = view && views.some(([v]) => v === view) ? view : views[0][0];

  const pickCat = (c: Category) => {
    setCat(c);
    setView(null);
    if (c === 'historico') return;
    const options = compsOf(world, c);
    // dentro da categoria, prefere uma competição em que o meu clube está
    const mine = options.find((o) => o.clubs.includes(human.id)) ?? options[0];
    if (mine) setComp(mine.id);
  };

  return (
    <div className="content">
      <div className="tabs">
        {CATS.map(([c, label]) => (
          <button key={c} className={c === cat ? 'on' : ''} onClick={() => pickCat(c)}>{label}</button>
        ))}
      </div>
      <div className="page">
        {cat === 'historico' ? <History world={world} /> : (
          <>
            <div className="comp-chips">
              {list.map((c) => (
                <button key={c.id} className={`chip-btn ${c.id === comp.id ? 'on' : ''} ${c.clubs.includes(human.id) ? 'mine' : ''}`}
                  onClick={() => { setComp(c.id); setView(null); }}>
                  {c.country ? <Flag nat={c.country} size={16} /> : null} {c.name}
                </button>
              ))}
            </div>
            <ChampionBanner world={world} comp={comp} />
            <div className="seg big-seg">
              {views.map(([v, label]) => (
                <button key={v} className={shownView === v ? 'on' : ''} onClick={() => setView(v)}>{label}</button>
              ))}
            </div>
            {shownView === 'tabela' && <Standings world={world} rows={sortTable(comp, world.fixtures)} zone={leagueZone(comp.table.length)} />}
            {shownView === 'liga' && <SwissView world={world} comp={comp} />}
            {shownView === 'grupos' && <GroupsView world={world} comp={comp} />}
            {shownView === 'mata' && <Bracket world={world} comp={comp} />}
            {shownView === 'artilharia' && <Scorers world={world} comp={comp} />}
            {shownView === 'jogos' && (comp.kind === 'league'
              ? <RoundFixtures key={comp.id} world={world} comp={comp} />
              : <DayFixtures key={comp.id} world={world} comp={comp} />)}
          </>
        )}
      </div>
    </div>
  );
}

// ---------- cabeçalho ----------

function ChampionBanner({ world, comp }: { world: World; comp: Competition }) {
  if (comp.kind !== 'league' && comp.clubs.length === 0) {
    return <p className="muted comp-note">Os participantes são definidos no fim da temporada: campeões e vices continentais + 3 convidados.</p>;
  }
  if (comp.kind === 'league' || !comp.champion) return null;
  const c = world.clubs[comp.champion];
  const ru = comp.runnerUp ? world.clubs[comp.runnerUp] : null;
  return (
    <div className={`champion-banner panel ${comp.champion === world.humanClubId ? 'mine' : ''}`}>
      <span className="trophy">🏆</span>
      <Crest spec={c.crest} size={40} initials={false} />
      <span><small className="muted">Campeão</small><br /><b className="gold upper">{c.name}</b></span>
      {ru && <span className="muted ru">vice: {ru.name}</span>}
    </div>
  );
}

// ---------- tabelas ----------

function leagueZone(n: number) {
  return (i: number) => (i < 4 ? 'zone-top' : i >= n - 3 ? 'zone-bottom' : '');
}

function Standings({ world, rows, zone, compact }: { world: World; rows: StandingRow[]; zone: (i: number) => string; compact?: boolean }) {
  const human = world.humanClubId;
  return (
    <div className="table-wrap">
      <div className="table-scroll">
        <table className="ttable standings">
          <tbody>
            <tr>
              <th>#</th><th className="l" colSpan={2}>Clube</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th>
              {!compact && <><th className="hide-sm">GP</th><th className="hide-sm">GC</th></>}
              <th>SG</th>
              {!compact && <th className="hide-sm">Últimos</th>}
            </tr>
            {rows.map((r, i) => {
              const c = world.clubs[r.club];
              return (
                <tr key={r.club} className={`${r.club === human ? 'me' : ''} ${zone(i)}`}>
                  <td className="strong pos-cell">{i + 1}</td>
                  <td style={{ width: 34 }}><Crest spec={c.crest} size={26} initials={false} /></td>
                  <td className="name ellipsis">{c.name}</td>
                  <td className="strong">{r.pts}</td>
                  <td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td>
                  {!compact && <><td className="hide-sm">{r.gf}</td><td className="hide-sm">{r.ga}</td></>}
                  <td>{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</td>
                  {!compact && <td className="hide-sm"><span className="form small">{r.form.slice(-5).map((x, k) => <b key={k} className={x}>{x}</b>)}</span></td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SwissView({ world, comp }: { world: World; comp: Competition }) {
  const rows = useMemo(() => sortTable(comp, world.fixtures), [comp, world.fixtures, world.day]); // eslint-disable-line react-hooks/exhaustive-deps
  const zone = (i: number) => (i < 8 ? 'zone-top' : i < 24 ? 'zone-mid' : 'zone-bottom');
  return (
    <>
      <p className="legend"><i className="lg-top" /> 1º–8º: oitavas direto <i className="lg-mid" /> 9º–24º: playoffs <i className="lg-bottom" /> 25º–36º: eliminados</p>
      <Standings world={world} rows={rows} zone={zone} />
    </>
  );
}

function GroupsView({ world, comp }: { world: World; comp: Competition }) {
  const groups = comp.groups ?? [];
  if (groups.length === 0) return <p className="muted">O sorteio dos grupos ainda não aconteceu.</p>;
  const zone = (i: number) => (i < 2 ? 'zone-top' : i === 2 ? 'zone-mid' : 'zone-bottom');
  return (
    <>
      <p className="legend"><i className="lg-top" /> 1º e 2º: oitavas <i className="lg-mid" /> 3º: vai para a Sul-Americana</p>
      <div className="groups-grid">
        {groups.map((g, gi) => (
          <div key={g.name}>
            <h3 className="sub">{g.name}</h3>
            <Standings world={world} rows={sortTable(groupAsCompetition(comp, gi, world.fixtures), world.fixtures)} zone={zone} compact />
          </div>
        ))}
      </div>
    </>
  );
}

// ---------- mata-mata ----------

function Bracket({ world, comp }: { world: World; comp: Competition }) {
  const stages = (comp.stages ?? []).map((s, i) => ({ s, i })).filter(({ s }) => s.kind === 'mata');
  return (
    <div className="bracket">
      {stages.map(({ s, i }) => {
        const ties = (comp.ties ?? []).filter((t) => t.stage === i);
        const dates = s.dates.map((d) => dateLabel(d)).join(' e ');
        return (
          <section key={s.key} className="panel stage">
            <h3 className="sub">{s.name} <small className="muted">· {s.legs === 2 ? 'ida e volta' : s.neutral ? 'jogo único, campo neutro' : 'jogo único'} · {dates}</small></h3>
            {ties.length === 0 ? <p className="muted">Sorteio quando a fase anterior terminar.</p>
              : ties.map((t, k) => <TieRow key={k} world={world} tie={t} />)}
          </section>
        );
      })}
    </div>
  );
}

function TieRow({ world, tie }: { world: World; tie: Tie }) {
  const human = world.humanClubId;
  const legs = tie.fixtureIds.map((id) => world.fixtures[id]);
  const agg = tieAggregate(tie, world.fixtures);
  const side = (id: string, right: boolean) => {
    const c = world.clubs[id];
    return (
      <span className={`tie-team ${right ? 'right' : ''} ${tie.winner === id ? 'won' : tie.winner ? 'lost' : ''}`}>
        {right && <span className="ellipsis">{c.name}</span>}
        <Crest spec={c.crest} size={24} initials={false} />
        {!right && <span className="ellipsis">{c.name}</span>}
      </span>
    );
  };
  // placar sempre do ponto de vista "a x b"
  const legText = (f: Fixture) => {
    if (!f.played) return dateLabel(world.calendar[f.day]?.date ?? '');
    const aHome = f.home === tie.a;
    const [ga, gb] = aHome ? [f.hg, f.ag] : [f.ag, f.hg];
    const pens = f.hp !== undefined ? ` (${aHome ? f.hp : f.ap}–${aHome ? f.ap : f.hp} pên.)` : '';
    return `${ga}–${gb}${pens}`;
  };
  return (
    <div className={`tie ${tie.a === human || tie.b === human ? 'mine' : ''}`}>
      {side(tie.a, true)}
      <span className="tie-score">
        {legs.length === 2 ? (
          <>
            {agg ? <b>{agg[0]} – {agg[1]}</b> : <b>x</b>}
            <small className="muted">{legText(legs[0])} · {legText(legs[1])}</small>
          </>
        ) : <b>{legs[0]?.played ? legText(legs[0]) : 'x'}</b>}
      </span>
      {side(tie.b, false)}
    </div>
  );
}

// ---------- artilharia ----------

function Scorers({ world, comp }: { world: World; comp: Competition }) {
  const openPlayer = useGame((s) => s.openPlayer);
  const human = world.humanClubId;
  const scorers = Object.entries(comp.scorers).sort((a, b) => b[1] - a[1]).slice(0, 25);
  const assists = Object.entries(comp.assists).sort((a, b) => b[1] - a[1]).slice(0, 10);
  // melhores notas (temporada inteira) entre os jogadores dos clubes da competição
  const inComp = new Set(comp.clubs);
  const minApps = comp.kind === 'league' ? 8 : 3;
  const best = Object.values(world.players)
    .filter((p) => p.clubId && inComp.has(p.clubId) && p.stats.apps >= minApps)
    .map((p) => ({ p, r: p.stats.ratingSum / p.stats.apps }))
    .sort((a, b) => b.r - a.r).slice(0, 10);
  return (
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
                <tr key={id} className={`click ${p?.clubId === human ? 'me' : ''}`} onClick={() => p && openPlayer(p.id)}>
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
        <table className="ttable best-ratings">
          <tbody>
            <tr><th>#</th><th className="l">Melhores notas</th><th>Nota</th></tr>
            {best.length === 0 && <tr><td colSpan={3} className="dim">Poucos jogos ainda.</td></tr>}
            {best.map(({ p, r }, i) => (
              <tr key={p.id} className={`click ${p.clubId === human ? 'me' : ''}`} onClick={() => openPlayer(p.id)}>
                <td>{i + 1}</td><td className="name">{p.name} <small className="dim">{world.clubs[p.clubId!]?.short}</small></td><td className="strong">{r.toFixed(2).replace('.', ',')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- jogos ----------

function FixtureRows({ world, fixtures, label }: { world: World; fixtures: Fixture[]; label: (f: Fixture) => string }) {
  const human = world.humanClubId;
  return (
    <div className="fixtures panel">
      {fixtures.length === 0 && <p className="muted">Nenhum jogo.</p>}
      {fixtures.map((f) => {
        const h = world.clubs[f.home], a = world.clubs[f.away];
        const mine = f.home === human || f.away === human;
        return (
          <div key={f.id} className={`fx ${mine ? 'mine' : ''}`}>
            <span className="fx-date muted">{label(f)}</span>
            <span className="team right ellipsis upper">{h.name}</span>
            <Crest spec={h.crest} size={26} initials={false} />
            <span className="score">{f.played ? <>{f.hg} – {f.ag}{f.hp !== undefined && <small className="pens">{f.hp}–{f.ap} pên.</small>}</> : 'x'}</span>
            <Crest spec={a.crest} size={26} initials={false} />
            <span className="team ellipsis upper">{a.name}</span>
          </div>
        );
      })}
    </div>
  );
}

function RoundFixtures({ world, comp }: { world: World; comp: Competition }) {
  const fixtures = comp.fixtureIds.map((id) => world.fixtures[id]);
  const maxRound = Math.max(1, ...fixtures.map((f) => f.round));
  const current = fixtures.filter((f) => !f.played).reduce((m, f) => Math.min(m, f.round), maxRound);
  const [round, setRound] = useState<number | null>(null);
  const shown = round ?? current;
  return (
    <>
      <div className="round-nav">
        <button className="btn dark small" disabled={shown <= 1} onClick={() => setRound(shown - 1)}>‹</button>
        <b className="upper">Rodada {shown} de {maxRound}</b>
        <button className="btn dark small" disabled={shown >= maxRound} onClick={() => setRound(shown + 1)}>›</button>
      </div>
      <FixtureRows world={world} fixtures={fixtures.filter((f) => f.round === shown)} label={(f) => dateLabel(world.calendar[f.day]?.date ?? '')} />
    </>
  );
}

/** copas e continentais: jogos agrupados por dia */
function DayFixtures({ world, comp }: { world: World; comp: Competition }) {
  const fixtures = comp.fixtureIds.map((id) => world.fixtures[id]);
  const days = [...new Set(fixtures.map((f) => f.day))].sort((a, b) => a - b);
  const current = days.find((d) => fixtures.some((f) => f.day === d && !f.played)) ?? days[days.length - 1];
  const [day, setDay] = useState<number | null>(null);
  if (days.length === 0) return <p className="muted">Os jogos aparecem aqui depois do sorteio.</p>;
  const shown = day ?? current;
  const k = days.indexOf(shown);
  const today = fixtures.filter((f) => f.day === shown);
  const st = today[0]?.stage !== undefined ? comp.stages?.[today[0].stage] : null;
  const label = (f: Fixture) => (f.group !== undefined ? comp.groups?.[f.group]?.name ?? '' : f.leg ? (f.leg === 1 ? 'Ida' : 'Volta') : f.neutral ? 'Neutro' : '');
  return (
    <>
      <div className="round-nav">
        <button className="btn dark small" disabled={k <= 0} onClick={() => setDay(days[k - 1])}>‹</button>
        <b className="upper center">{st?.name ?? ''}<br /><small className="muted">{dateLabel(world.calendar[shown]?.date ?? '', true)}</small></b>
        <button className="btn dark small" disabled={k >= days.length - 1} onClick={() => setDay(days[k + 1])}>›</button>
      </div>
      <FixtureRows world={world} fixtures={today} label={label} />
    </>
  );
}

// ---------- histórico ----------

function History({ world }: { world: World }) {
  const openPlayer = useGame((s) => s.openPlayer);
  const archive = [...world.archive].reverse();
  const [idx, setIdx] = useState(0);
  const trophies = [...(world.career?.trophies ?? [])].reverse();
  const a: SeasonArchive | undefined = archive[idx];
  return (
    <>
      <section className="panel">
        <h3 className="sub">Seus títulos</h3>
        {trophies.length === 0 ? <p className="muted">Nenhum título ainda. Ganhe a liga, uma copa ou um continental!</p> : (
          <div className="trophy-list">
            {trophies.map((t, i) => <span key={i} className="trophy-chip">🏆 {t.name} <small className="muted">{seasonLabel(t.season)}</small></span>)}
          </div>
        )}
      </section>
      {!a ? <p className="muted">O histórico de campeões aparece quando a primeira temporada terminar.</p> : (
        <>
          <div className="round-nav">
            <button className="btn dark small" disabled={idx >= archive.length - 1} onClick={() => setIdx(idx + 1)}>‹</button>
            <b className="upper">Temporada {seasonLabel(a.season)}</b>
            <button className="btn dark small" disabled={idx <= 0} onClick={() => setIdx(idx - 1)}>›</button>
          </div>
          <ArchiveChampions world={world} a={a} />
          {a.awards && <Awards world={world} a={a} onOpen={openPlayer} />}
        </>
      )}
    </>
  );
}

export function Awards({ world, a, onOpen }: { world: World; a: SeasonArchive; onOpen: (id: number) => void }) {
  const aw = a.awards!;
  return (
    <section className="panel awards">
      <h3 className="sub">Prêmios individuais</h3>
      <div className="award-list">
        {aw.ballonDor.map((e, i) => (
          <AwardLine key={e.playerId} world={world} icon={['🥇', '🥈', '🥉'][i]} title={i === 0 ? 'Bola de Ouro' : `Bola de Ouro · ${i + 1}º`} e={e} onOpen={onOpen} />
        ))}
        {aw.goldenBoot && <AwardLine world={world} icon="👟" title={`Chuteira de Ouro · ${aw.goldenBoot.value} gols`} e={aw.goldenBoot} onOpen={onOpen} />}
        {aw.revelation && <AwardLine world={world} icon="🌟" title="Revelação" e={aw.revelation} onOpen={onOpen} />}
      </div>
      {aw.teamOfYear.length > 0 && (
        <>
          <h3 className="sub">Time do Ano</h3>
          <div className="team-year">
            {aw.teamOfYear.map((e) => (
              <button key={e.playerId} className={`toy ${e.clubId && e.clubId === world.humanClubId ? 'mine' : ''}`} onClick={() => world.players[e.playerId] && onOpen(e.playerId)}>
                <b>{e.pos}</b> <span className="ellipsis">{e.name}</span> <small className="muted">{e.clubId ? world.clubs[e.clubId]?.short ?? '' : ''}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function ArchiveChampions({ world, a }: { world: World; a: SeasonArchive }) {
  const name = (id: string) => a.names?.[id] ?? world.leagues.find((l) => l.id === id)?.name ?? id;
  const groups: [string, string[]][] = [
    ['Ligas', world.leagues.map((l) => l.id)],
    ['Copas nacionais', world.leagues.flatMap((l) => [`COPA-${l.id}`, `CLIGA-${l.id}`])],
    ['Continentais', CONT_ORDER],
  ];
  return (
    <>
      {groups.map(([title, ids]) => {
        const rows = ids.filter((id) => a.champions[id] && world.clubs[a.champions[id]]);
        if (rows.length === 0) return null;
        return (
          <section key={title} className="panel">
            <h3 className="sub">{title}</h3>
            <div className="champs">
              {rows.map((id) => {
                const c = world.clubs[a.champions[id]];
                const top = a.topScorers[id];
                return (
                  <div key={id} className={`champ ${c.id === world.humanClubId ? 'mine' : ''}`}>
                    <Crest spec={c.crest} size={30} initials={false} />
                    <span><small className="muted">{name(id)}</small><br />{c.name}
                      {top && <><br /><small className="muted top-sc">artilheiro: {top.name} ({top.goals})</small></>}</span>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}

function AwardLine({ world, icon, title, e, onOpen }: { world: World; icon: string; title: string; e: AwardEntry; onOpen: (id: number) => void }) {
  const c = e.clubId ? world.clubs[e.clubId] : null;
  return (
    <button className="award" onClick={() => world.players[e.playerId] && onOpen(e.playerId)}>
      <span className="award-icon">{icon}</span>
      <span><small className="muted">{title}</small><br /><b>{e.name}</b> {c && <small className="muted">· {c.name}</small>}</span>
    </button>
  );
}
