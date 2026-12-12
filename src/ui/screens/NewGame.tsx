import { useEffect, useMemo, useState } from 'react';
import { createWorld } from '../../sim/data/build';
import { startCareer, boardObjective } from '../../sim/career/career';
import { clubLevel } from '../../sim/team/level';
import type { World } from '../../sim/types';
import { rawData } from '../data';
import { useGame } from '../store';
import { freeSlotId, saveWorld } from '../save';
import { Crest } from '../components/Crest';

function expectation(obj: number, size: number): string {
  if (obj <= 2) return 'Briga pelo título';
  if (obj <= 5) return 'Vaga continental';
  if (obj <= size - 6) return 'Meio de tabela';
  return 'Fugir do rebaixamento';
}

export function NewGame() {
  const go = useGame((s) => s.go);
  const loadGame = useGame((s) => s.loadGame);
  const [world, setWorld] = useState<World | null>(null);
  const [league, setLeague] = useState('ENG');
  const [clubId, setClubId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));

  useEffect(() => {
    const t = setTimeout(() => setWorld(createWorld(rawData, { seed })), 30);
    return () => clearTimeout(t);
  }, [seed]);

  const clubs = useMemo(() => {
    if (!world) return [];
    const lg = world.leagues.find((l) => l.id === league);
    if (!lg) return [];
    return lg.clubIds
      .map((id) => world.clubs[id])
      .map((c) => ({ c, lv: Math.round(clubLevel(world, c)), obj: boardObjective(world, c.id) }))
      .sort((a, b) => a.obj - b.obj);
  }, [world, league]);

  if (!world) return <div className="busy"><div className="box"><h2>Preparando o mundo…</h2><div className="progress"><i style={{ width: '60%' }} /></div></div></div>;

  const confirm = async () => {
    if (!clubId) return;
    const slot = (await freeSlotId().catch(() => null)) ?? `jogo-${Date.now().toString(36)}`;
    startCareer(world, clubId, name || 'Você');
    await saveWorld(world, slot).catch(() => undefined);
    loadGame(world, slot);
  };
  const size = clubs.length;

  return (
    <div className="content">
      <div className="page">
        <div className="row" style={{ marginBottom: 8 }}>
          <button className="btn dark small" onClick={() => go('start')}>‹ Voltar</button>
          <h1 className="title upper grow" style={{ margin: 0 }}>Novo jogo</h1>
          <label className="name-input">
            <span className="muted">Seu nome</span>
            <input value={name} maxLength={24} placeholder="Manager" onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        <div className="tabs league-tabs">
          {world.leagues.map((l) => (
            <button key={l.id} className={l.id === league ? 'on' : ''} onClick={() => { setLeague(l.id); setClubId(null); }}>{l.name}</button>
          ))}
        </div>
        <div className="club-grid">
          {clubs.map(({ c, lv, obj }) => (
            <button key={c.id} className={`club-card card-btn ${clubId === c.id ? 'on' : ''}`} onClick={() => setClubId(c.id)}>
              <Crest spec={c.crest} size={52} />
              <div className="grow">
                <div className="club-name ellipsis">{c.name}</div>
                <div className="muted small">{expectation(obj, size)}</div>
              </div>
              <div className="bubble">{lv}</div>
            </button>
          ))}
        </div>
        <div className="newgame-foot">
          <span className="muted small">Mundo nº {seed}</span>
          <span className="grow" />
          <button className="btn green" disabled={!clubId} onClick={confirm}>
            {clubId ? `Assumir o ${world.clubs[clubId].name}` : 'Escolha um clube'}
          </button>
        </div>
      </div>
    </div>
  );
}
