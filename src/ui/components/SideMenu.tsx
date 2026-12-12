import { useGame, type Screen } from '../store';

interface Item { icon: string; label: string; screen?: Screen; soon?: string }

const MAIN: Item[] = [
  { icon: '🏠', label: 'Início', screen: 'home' },
  { icon: '👕', label: 'Elenco', screen: 'squad' },
  { icon: '📋', label: 'Escalação e táticas', screen: 'lineup' },
  { icon: '🏆', label: 'Competições', screen: 'competitions' },
  { icon: '📅', label: 'Calendário', screen: 'calendar' },
  { icon: '🔺', label: 'Treino do time', screen: 'training' },
  { icon: '💱', label: 'Mercado', screen: 'market' },
];
const CLUB: Item[] = [
  { icon: '🏟️', label: 'Estádio', screen: 'stadium' },
  { icon: '🤓', label: 'Analista de dados', screen: 'analyst' },
  { icon: '👔', label: 'Diretoria', screen: 'board' },
  { icon: '📰', label: 'Sala de imprensa', screen: 'press' },
  { icon: '💼', label: 'Patrocinadores', screen: 'sponsors' },
  { icon: '🩺', label: 'Médico', screen: 'doctor' },
  { icon: '⚖️', label: 'Advogado', screen: 'lawyer' },
  { icon: '🤝', label: 'Rivais', screen: 'rivals' },
];

export function SideMenu() {
  const open = useGame((s) => s.menuOpen);
  const screen = useGame((s) => s.screen);
  const go = useGame((s) => s.go);
  const setMenu = useGame((s) => s.setMenu);
  const quit = useGame((s) => s.quitToStart);
  const save = useGame((s) => s.save);
  if (!open) return null;
  const item = (it: Item) => (
    <button key={it.label} className={it.screen === screen ? 'on' : ''} onClick={() => (it.screen ? go(it.screen) : go('soon', it.label))}>
      <span className="mi">{it.icon}</span>{it.label}
      {it.soon && <span className="soon-tag">em breve</span>}
    </button>
  );
  return (
    <>
      <div className="menu-backdrop" onClick={() => setMenu(false)} />
      <nav className="side-menu">
        {MAIN.map(item)}
        <h4>Clube</h4>
        {CLUB.map(item)}
        <h4>Jogo</h4>
        {item({ icon: '⚙️', label: 'Configurações', screen: 'settings' })}
        <button onClick={async () => { await save(); quit(); }}><span className="mi">💾</span>Salvar e sair</button>
      </nav>
    </>
  );
}
