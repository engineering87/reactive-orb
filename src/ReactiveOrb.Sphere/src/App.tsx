import { lazy, Suspense } from 'react';
import { ControlDock } from './components/ControlDock';
import { EventFeed } from './components/EventFeed';
import { LastEvent } from './components/LastEvent';
import { StatsPanel } from './components/StatsPanel';
import { TopBar } from './components/TopBar';
import { useKeyboardShortcuts, useTimelineTicker, useTrafficGenerator } from './hooks/useBackgroundLoops';
import { useServiceCatalog } from './hooks/useServiceCatalog';
import { useWartConnection } from './hooks/useWartConnection';

// three.js is the bulk of the bundle: load it in its own chunk while the HUD paints.
const OrbScene = lazy(() => import('./scene/OrbScene').then((m) => ({ default: m.OrbScene })));

export default function App() {
  useWartConnection();
  useServiceCatalog();
  useTimelineTicker();
  useTrafficGenerator();
  useKeyboardShortcuts();

  return (
    <div className="app">
      <div className="stage">
        <Suspense fallback={<div className="stage__loading">Waking up the orb…</div>}>
          <OrbScene />
        </Suspense>
      </div>

      <div className="hud">
        <TopBar />
        <StatsPanel />
        <EventFeed />
        <LastEvent />
        <ControlDock />
      </div>
    </div>
  );
}
