import { useState } from 'react';
import { useGame, useWorld } from '../store';
import { Flag } from '../components/Flag';
import { Credits } from '../components/MarketBits';
import { ovr } from '../../sim/player/ratings';
import { bestTrainee, chanceFor, seasonGainCap, trainerAccepts } from '../../sim/player/training';
import {
  hasUniversal, INSTANT_COST, instantTraining, MAX_TRAINING_LEVEL, setAutoTraining, setTrainee, trainingCenterCost,
  UNIVERSAL_COST, unlockUniversal, upgradeTrainingCenter,
} from '../../sim/career/trainingActions';
import { ensureCareer } from '../../sim/career/progress';
import type { Club, Player, TrainerKind, World } from '../../sim/types';
import { dateLabel, money } from '../format';

const KIND_LABEL: Record<TrainerKind, string> = {
  ATA: 'Atacantes', MEI: 'Meio-campistas', DEF: 'Defensores', GOL: 'Goleiros', UNI: 'Universal',
};
const KIND_ICON: Record<TrainerKind, string> = { ATA: '⚽', MEI: '🎯', DEF: '🛡️', GOL: '🧤', UNI: '⭐' };

function ChanceBar({ v }: { v: number }) {
  const pc = Math.round(v * 100);
  const c = pc >= 60 ? '#36c42e' : pc >= 30 ? '#f2c919' : '#e0343e';
  return (
    <div className="chance">
      <span className="chance-bar"><i style={{ width: `${Math.max(3, pc)}%`, background: c }} /></span>
      <b>{pc}%</b>
    </div>
  );
}

function lastResult(world: World, playerId: number): string | null {
  const log = world.career?.trainingLog ?? [];
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].playerId === playerId) return log[i].success ? `▲ evoluiu para ${log[i].ovr}` : 'sem evolução no último ciclo';
  }
  return null;
}

export function Training() {
  const world = useWorld();
  const notify = useGame((s) => s.notify);
  const openPlayer = useGame((s) => s.openPlayer);
  const club = world.clubs[world.humanClubId!];
  const career = ensureCareer(world);
  const [picker, setPicker] = useState<number | null>(null);
  const cycles = world.settings.trainingPerDay;
  const centerCost = trainingCenterCost(club);
  const log = [...career.trainingLog].reverse().slice(0, 14);

  const doInstant = (i: number) => {
    const r = instantTraining(world, i);
    if (typeof r === 'string') return notify(r, 'bad');
    const p = world.players[r.playerId];
    notify(r.success ? `▲ ${p.name} evoluiu! Agora tem ${ovr(p)}.` : `${p.name} não evoluiu desta vez.`, r.success ? 'ok' : 'bad');
  };

  return (
    <div className="content">
      <div className="page">
        <div className="panel training-head">
          <div className="grow">
            <h1 className="title upper">Treine seus jogadores para melhorar o seu plantel!</h1>
            <p className="muted">Cada professor treina 1 jogador por ciclo. Seu time faz {cycles} ciclo(s) por dia de jogo.
              A chance depende de idade, potencial, moral, overall e do centro de treino.</p>
          </div>
          <div className="training-side">
            <div className="row"><Credits n={career.credits} /><span className="muted">créditos de treino</span></div>
            <label className="toggle">
              <input type="checkbox" checked={career.autoTraining} onChange={(e) => { setAutoTraining(world, e.target.checked); notify(e.target.checked ? 'O auxiliar vai escolher os treinados todo dia.' : 'Agora você escolhe quem treina.'); }} />
              <span>Auxiliar escolhe os treinados</span>
            </label>
          </div>
        </div>

        <div className="trainers">
          {club.trainers.map((t, i) => {
            const p = t.playerId !== null ? world.players[t.playerId] : null;
            const ch = p ? chanceFor(world, club, p, t.kind) : 0;
            const res = p ? lastResult(world, p.id) : null;
            return (
              <div key={t.kind} className="panel trainer">
                <div className="trainer-head"><span>{KIND_ICON[t.kind]}</span> Professor · {KIND_LABEL[t.kind]}</div>
                {p ? (
                  <>
                    <button className="trainee" onClick={() => openPlayer(p.id)}>
                      <span className="bubble">{ovr(p)}</span>
                      <span className="grow">
                        <b className="upper ellipsis">{p.name}</b>
                        <span className="row muted"><Flag nat={p.nationality} size={18} /> {p.pos} · {p.age} anos</span>
                      </span>
                    </button>
                    <ChanceBar v={ch} />
                    <div className="muted small-line">
                      Temporada: +{p.seasonGain} de no máximo +{seasonGainCap(p.age)}
                      {ch <= 0 && <b className="bad"> · limite atingido, troque o jogador</b>}
                    </div>
                    {res && <div className={`small-line ${res.startsWith('▲') ? 'ok' : 'muted'}`}>{res}</div>}
                  </>
                ) : (
                  <p className="muted">Nenhum jogador escolhido.</p>
                )}
                <div className="row trainer-actions">
                  <button className="btn dark small" onClick={() => setPicker(i)}>Trocar</button>
                  <button className="btn green small" disabled={!p || ch <= 0 || career.credits < INSTANT_COST} onClick={() => doInstant(i)}>
                    Treino instantâneo <Credits n={INSTANT_COST} />
                  </button>
                </div>
              </div>
            );
          })}
          {!hasUniversal(club) && (
            <div className="panel trainer locked">
              <div className="trainer-head"><span>⭐</span> Treinador universal</div>
              <p className="muted">Treina um jogador de qualquer posição, com chance 15% maior.</p>
              <button className="btn gold small" disabled={career.credits < UNIVERSAL_COST}
                onClick={() => { const e = unlockUniversal(world); notify(e ?? 'Treinador universal contratado!', e ? 'bad' : 'ok'); }}>
                Desbloquear <Credits n={UNIVERSAL_COST} />
              </button>
            </div>
          )}
        </div>

        <div className="two-cols">
          <div className="panel">
            <h3 className="sub">Centro de treino · nível {club.trainingLevel}</h3>
            <p className="muted">Cada nível aumenta em 6% a chance de evolução de todos os treinos.</p>
            {club.trainingLevel < MAX_TRAINING_LEVEL ? (
              <button className="btn small" disabled={club.cash < centerCost}
                onClick={() => { if (confirm(`Melhorar o centro de treino para o nível ${club.trainingLevel + 1} por ${money(centerCost)}?`)) { const e = upgradeTrainingCenter(world); notify(e ?? `Centro de treino agora no nível ${club.trainingLevel}!`, e ? 'bad' : 'ok'); } }}>
                Melhorar para nível {club.trainingLevel + 1} · {money(centerCost)}
              </button>
            ) : <p className="gold">Nível máximo!</p>}
          </div>
          <div className="panel">
            <h3 className="sub">Últimos treinos</h3>
            {log.length === 0 && <p className="muted">Os resultados aparecem aqui quando o dia avançar.</p>}
            {log.map((e, i) => {
              const p = world.players[e.playerId];
              const gd = world.calendar[Math.min(e.day, world.calendar.length - 1)];
              return (
                <div key={i} className="log-line">
                  <span className="muted">{gd ? dateLabel(gd.date) : ''}</span>
                  <span className="grow ellipsis">{p?.name ?? '—'}</span>
                  {e.success ? <b className="ok">▲ {e.ovr}</b> : <span className="muted">—</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {picker !== null && <TraineePicker world={world} club={club} index={picker} onClose={() => setPicker(null)} />}
    </div>
  );
}

function TraineePicker({ world, club, index, onClose }: { world: World; club: Club; index: number; onClose: () => void }) {
  const notify = useGame((s) => s.notify);
  const t = club.trainers[index];
  const taken = new Set(club.trainers.filter((x) => x !== t && x.playerId !== null).map((x) => x.playerId!));
  const best = bestTrainee(world, club, t.kind, 1.2, taken);
  const options: { p: Player; ch: number }[] = club.squad
    .map((id) => world.players[id])
    .filter((p) => trainerAccepts(t.kind, p.pos))
    .map((p) => ({ p, ch: chanceFor(world, club, p, t.kind) }))
    .sort((a, b) => b.ch - a.ch || ovr(b.p) - ovr(a.p));
  const choose = (id: number | null) => {
    const e = setTrainee(world, index, id);
    notify(e ?? (id !== null ? `${world.players[id].name} vai treinar com o professor de ${KIND_LABEL[t.kind].toLowerCase()}.` : 'Professor sem jogador.'), e ? 'bad' : 'ok');
    if (!e) onClose();
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Professor · {KIND_LABEL[t.kind]}</h2>
          <button className="close-x" onClick={onClose}>✕</button>
        </div>
        {best && <button className="btn green small" onClick={() => choose(best.id)}>Melhor candidato: {best.name}</button>}
        <div className="table-wrap" style={{ marginTop: 10 }}>
          <div className="table-scroll">
            <table className="ttable">
              <tbody>
                <tr><th className="l">Jogador</th><th>IDD</th><th>POS</th><th>OVR</th><th>Temp.</th><th>Chance</th><th /></tr>
                {options.map(({ p, ch }) => (
                  <tr key={p.id} className={`click ${t.playerId === p.id ? 'me' : ''}`} onClick={() => choose(p.id)}>
                    <td className="name">{p.name}{p.injury ? ' ✚' : ''}{taken.has(p.id) ? <span className="tag trn"> treinando</span> : null}</td>
                    <td className="dim">{p.age}</td>
                    <td className="dim">{p.pos}</td>
                    <td className="strong">{ovr(p)}</td>
                    <td className="dim">+{p.seasonGain}/{seasonGainCap(p.age)}</td>
                    <td className="strong">{Math.round(ch * 100)}%</td>
                    <td>{t.playerId === p.id ? '✓' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="modal-foot"><button className="btn dark" onClick={() => choose(null)}>Deixar sem jogador</button></div>
      </div>
    </div>
  );
}
