import { useEffect, useState } from 'react';
import { listSaves, loadWorld, type SaveMeta } from '../save';
import { useGame } from '../store';
import { dateLabel, seasonLabel } from '../format';

export function Start() {
  const go = useGame((s) => s.go);
  const loadGame = useGame((s) => s.loadGame);
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    listSaves().then(setSaves).catch(() => setSaves([]));
  }, []);
  const auto = saves?.find((s) => s.id === 'auto');
  const cont = async () => {
    setLoading(true);
    const w = await loadWorld('auto');
    if (w) loadGame(w);
    setLoading(false);
  };
  return (
    <div className="start">
      <div className="start-logo">
        <span className="ball">⚽</span>
        <h1>MANAGER <span className="gold">SEM ESPERA</span></h1>
        <p className="muted">Seu jogo de manager offline. Avance quantos dias quiser.</p>
      </div>
      <div className="start-actions">
        {auto && (
          <button className="btn green block" onClick={cont} disabled={loading}>
            {loading ? 'Carregando…' : 'Continuar'}
          </button>
        )}
        {auto && (
          <p className="save-line">
            {auto.clubName} · {auto.managerName} · temporada {seasonLabel(auto.season)}{auto.date ? ` · ${dateLabel(auto.date)}` : ''}
          </p>
        )}
        <button className={`btn block ${auto ? '' : 'green'}`} onClick={() => go('newgame')}>Novo jogo</button>
        {auto && <p className="muted small-note">Começar um novo jogo substitui o salvamento atual.</p>}
      </div>
    </div>
  );
}
