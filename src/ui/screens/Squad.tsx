import { useGame, useWorld } from '../store';
import { Crest } from '../components/Crest';
import { Flag } from '../components/Flag';
import { Meter, Shirt, Status } from '../components/PlayerBits';
import { boardObjective, leaguePosition } from '../../sim/career/career';
import { teamRatings } from '../../sim/team/lineup';
import { ovr } from '../../sim/player/ratings';
import { ATTR_OF, POSITIONS, SECTOR_OF } from '../../sim/team/formations';
import type { Player, Sector } from '../../sim/types';
import { money, rating } from '../format';

const GROUPS: [Sector, string][] = [['GOL', 'Goleiros'], ['DEF', 'Defensores'], ['MEI', 'Meio-campistas'], ['ATA', 'Atacantes']];

export function Squad() {
  const world = useWorld();
  const openPlayer = useGame((s) => s.openPlayer);
  const go = useGame((s) => s.go);
  const club = world.clubs[world.humanClubId!];
  const mgr = world.managers[club.managerId];
  const players = club.squad.map((id) => world.players[id]);
  const tr = teamRatings(world.players, club.tactics.formation, club.lineup);
  const value = players.reduce((s, p) => s + p.value, 0);
  const withApps = players.filter((p) => p.stats.apps > 0);
  const bestRated = [...withApps].sort((a, b) => b.stats.ratingSum / b.stats.apps - a.stats.ratingSum / a.stats.apps)[0];
  const star = [...players].sort((a, b) => ovr(b) - ovr(a))[0];
  const scorer = [...players].sort((a, b) => b.stats.goals - a.stats.goals)[0];
  const starters = new Set(club.lineup);
  const [c1, c2] = club.crest.colors;

  const rowsOf = (sec: Sector) =>
    players
      .filter((p) => SECTOR_OF[p.pos] === sec)
      .sort((a, b) => POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || ovr(b) - ovr(a));

  const statLine = (label: string, p: Player | undefined, val: string) => (
    <div className="stat-line" onClick={() => p && openPlayer(p.id)}>
      <span className="muted">{label}</span>
      <b className="grow ellipsis upper">{p ? p.name.split(' ').slice(-1)[0] : '—'}</b>
      <span className="stat-val">{val}</span>
    </div>
  );

  return (
    <div className="content">
      <div className="page">
        <div className="squad-strip panel">
          <span>🏆 Posição: <b>{leaguePosition(world, club.id) || '—'}</b></span>
          <span>😠 Objetivo: <b>{boardObjective(world, club.id)}</b></span>
          <button className="link" onClick={() => go('lineup')}>📋 <b>{club.tactics.formation}</b></button>
          <span title="Valor do elenco"><span className="coin-s">$</span> <b>{money(value)}</b></span>
        </div>
        <div className="squad-head panel">
          <div className="squad-info">
            <div className="row">
              <Crest spec={club.crest} size={54} />
              <div className="grow">
                <div className="club-title upper ellipsis">{club.name}</div>
                <div className="cyan">{mgr.name}</div>
              </div>
            </div>
            {statLine('Maior nota:', bestRated, bestRated ? rating(bestRated.stats.ratingSum / bestRated.stats.apps) : '—')}
            {statLine('Craque:', star, star ? String(ovr(star)) : '—')}
            {statLine('Artilheiro:', scorer?.stats.goals ? scorer : undefined, String(scorer?.stats.goals ?? 0))}
          </div>
          <div className="sector-pitch">
            <div className="pitch-3d" />
            <div className="sector-bubbles">
              {(['GOL', 'DEF', 'MEI', 'ATA'] as Sector[]).map((s) => (
                <div key={s} className="bubble labeled"><small>{{ GOL: 'Gol', DEF: 'Zag', MEI: 'Mei', ATA: 'Ata' }[s]}</small>{tr[s]}</div>
              ))}
              <div className="bubble big labeled"><small>Time</small>{tr.overall}</div>
            </div>
          </div>
        </div>

        <div className="table-wrap">
          <div className="table-scroll">
            <table className="ttable">
              {GROUPS.map(([sec, label]) => (
                <tbody key={sec}>
                  <tr>
                    <th style={{ width: 46 }} />
                    <th className="l">{label}</th>
                    <th>IDD</th><th>NAC</th><th>POS</th><th>ATA</th><th>DEF</th><th>MÉD</th>
                    <th className="hide-sm">CF</th><th className="hide-sm">MOR</th><th>STATUS</th><th>VALOR</th>
                  </tr>
                  {rowsOf(sec).map((p) => {
                    const main = ATTR_OF[p.pos];
                    return (
                      <tr key={p.id} className="click" onClick={() => openPlayer(p.id)}>
                        <td><Shirt n={p.shirt} color={starters.has(p.id) ? c1 : '#8a97ab'} trim={starters.has(p.id) ? c2 : '#c9d1dc'} /></td>
                        <td className="name">{p.name}</td>
                        <td className="dim">{p.age}</td>
                        <td><Flag nat={p.nationality} /></td>
                        <td className="dim">{p.pos}</td>
                        <td className={main === 'ata' ? 'strong' : 'dim'}>{p.ata}</td>
                        <td className={main === 'def' ? 'strong' : 'dim'}>{p.def}</td>
                        <td className={main === 'med' ? 'strong' : 'dim'}>{p.med}</td>
                        <td className="hide-sm"><Meter v={p.fitness} /></td>
                        <td className="hide-sm"><Meter v={p.morale} /></td>
                        <td><Status p={p} world={world} /></td>
                        <td className="strong">{money(p.value)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
