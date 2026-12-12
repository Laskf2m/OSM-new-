import { useGame } from '../store';
import { Avatar } from './Avatar';
import { money, dateLabel, seasonLabel } from '../format';
import { Credits } from './MarketBits';
import { marketAlerts } from '../screens/Market';

export function TopBar() {
  useGame((s) => s.rev);
  const world = useGame((s) => s.world);
  const screen = useGame((s) => s.screen);
  const go = useGame((s) => s.go);
  const setMenu = useGame((s) => s.setMenu);
  const live = useGame((s) => s.live);
  if (!world || !world.humanClubId) return null;
  const club = world.clubs[world.humanClubId];
  const mgr = world.managers[club.managerId];
  const gd = world.calendar[Math.min(world.day, world.calendar.length - 1)];
  const over = world.day >= world.calendar.length;
  const alerts = marketAlerts(world);
  return (
    <header className="topbar">
      {screen !== 'home' && screen !== 'live' && (
        <button className="back" onClick={() => go('home')} aria-label="Voltar">‹</button>
      )}
      <button className="avatar-btn" onClick={() => go('board')} title="Diretoria e nível do manager"><Avatar seed={mgr.avatarSeed} size={42} level={world.career?.level ?? 1} /></button>
      <span className={`pill pill-cash ${club.cash < 0 ? 'neg' : ''}`} title="Caixa do clube">
        <span className="coin">$</span>{money(club.cash)}
      </span>
      <button className="pill pill-credits" onClick={() => go('training')} title="Créditos de treino"><Credits n={world.career?.credits ?? 0} /></button>
      <span className="pill pill-date hide-sm">
        {over ? `Fim da temporada ${seasonLabel(world.season)}` : `${dateLabel(gd.date, true)} · ${seasonLabel(world.season)}`}
      </span>
      <span className="spacer" />
      {live && screen !== 'live' && (
        <button className="btn green small" onClick={() => go('live')}>Voltar à partida</button>
      )}
      <button className="icon-btn" onClick={() => useGame.getState().openMarket(alerts ? 'negociacoes' : 'lista')} aria-label="Mercado" title="Mercado">💱{alerts > 0 && <span className="badge">{alerts}</span>}</button>
      <button className="icon-btn" onClick={() => go('competitions')} aria-label="Competições" title="Competições">🏆</button>
      <button className="icon-btn" onClick={() => go('squad')} aria-label="Elenco" title="Elenco">👕</button>
      <button className="icon-btn" onClick={() => setMenu(true)} aria-label="Menu">
        <span className="burger"><i /><i /><i /></span>
      </button>
    </header>
  );
}
