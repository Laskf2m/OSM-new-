import { useGame } from './store';
import { TopBar } from './components/TopBar';
import { SideMenu } from './components/SideMenu';
import { BusyOverlay, JobOffersModal, ReportModal, SeasonReportModal } from './components/Modals';
import { PlayerSheet } from './components/PlayerSheet';
import { Start } from './screens/Start';
import { NewGame } from './screens/NewGame';
import { Home } from './screens/Home';
import { Squad } from './screens/Squad';
import { Lineup } from './screens/Lineup';
import { Competitions } from './screens/Competitions';
import { LiveMatch } from './screens/LiveMatch';
import { Soon } from './screens/Soon';
import { Training } from './screens/Training';
import { Market } from './screens/Market';
import { ToastView } from './components/MarketBits';
import { Board, Doctor, Lawyer, Sponsors, Stadium } from './screens/Club';
import { Analyst } from './screens/Analyst';
import { Press } from './screens/Press';
import { Rivals } from './screens/Rivals';
import { Settings } from './screens/Settings';
import { Calendar } from './screens/Calendar';
import { ErrorBoundary } from './components/ErrorBoundary';

export function App() {
  const screen = useGame((s) => s.screen);
  const hasWorld = useGame((s) => !!s.world);
  const inGame = hasWorld && screen !== 'start' && screen !== 'newgame';
  return (
    <div className="app">
      {inGame && <TopBar />}
      <ErrorBoundary key={screen}>
      {screen === 'start' && <Start />}
      {screen === 'newgame' && <NewGame />}
      {inGame && screen === 'home' && <Home />}
      {inGame && screen === 'squad' && <Squad />}
      {inGame && screen === 'lineup' && <Lineup />}
      {inGame && screen === 'competitions' && <Competitions />}
      {inGame && screen === 'live' && <LiveMatch />}
      {inGame && screen === 'training' && <Training />}
      {inGame && screen === 'market' && <Market />}
      {inGame && screen === 'soon' && <Soon />}
      {inGame && screen === 'calendar' && <Calendar />}
      {inGame && screen === 'board' && <Board />}
      {inGame && screen === 'stadium' && <Stadium />}
      {inGame && screen === 'sponsors' && <Sponsors />}
      {inGame && screen === 'doctor' && <Doctor />}
      {inGame && screen === 'lawyer' && <Lawyer />}
      {inGame && screen === 'analyst' && <Analyst />}
      {inGame && screen === 'press' && <Press />}
      {inGame && screen === 'rivals' && <Rivals />}
      {inGame && screen === 'settings' && <Settings />}
      </ErrorBoundary>
      {inGame && <SideMenu />}
      {inGame && <PlayerSheet />}
      {inGame && <ReportModal />}
      {inGame && <SeasonReportModal />}
      {inGame && <JobOffersModal />}
      {inGame && <ToastView />}
      <BusyOverlay />
    </div>
  );
}
