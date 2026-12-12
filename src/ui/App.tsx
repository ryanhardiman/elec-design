import { NavLink, Route, Routes } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../store/db';
import { Button, DISCLAIMER } from './components/ui';
import { Projects } from './screens/Projects';
import { ProjectLayout } from './screens/project/ProjectLayout';
import { Library } from './screens/Library';
import { QuickCalcs } from './screens/QuickCalcs';
import { DataScreen } from './screens/DataScreen';
import { TableEditor } from './screens/TableEditor';
import { Settings } from './screens/Settings';
import { QuickReference } from './screens/QuickReference';

const NAV = [
  { to: '/', label: 'Projects', icon: '▤' },
  { to: '/library', label: 'Library', icon: '❏' },
  { to: '/calc', label: 'Calcs', icon: '∑' },
  { to: '/data', label: 'Data', icon: '⛁' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
];

function DisclaimerGate() {
  const s = useLiveQuery(() => db.settings.get('settings'), [], null);
  if (s === null || s?.disclaimerAcceptedAt) return null; // null = still loading
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-w-lg rounded-lg bg-white p-5 shadow-xl">
        <h2 className="mb-2 text-lg font-semibold">Before you start</h2>
        <p className="mb-4 text-sm text-slate-700">{DISCLAIMER}</p>
        <Button
          kind="primary"
          onClick={() =>
            void db.settings.put({ id: 'settings', userName: '', company: '', licenceNo: '', recNo: '', ...s, disclaimerAcceptedAt: new Date().toISOString() })
          }
        >
          I understand
        </Button>
      </div>
    </div>
  );
}

export function App() {
  return (
    <div className="min-h-screen pb-16 sm:pb-0">
      <header className="no-print bg-[#1e3a5f] text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2">
          <NavLink to="/" className="font-semibold">
            ⚡ AU Electrical Design <span className="text-xs font-normal text-blue-200">Class 1a · VIC</span>
          </NavLink>
          <nav className="hidden gap-1 sm:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `rounded px-3 py-1 text-sm ${isActive ? 'bg-white/20' : 'hover:bg-white/10'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 py-4 sm:px-4">
        <Routes>
          <Route path="/" element={<Projects />} />
          <Route path="/p/:id/*" element={<ProjectLayout />} />
          <Route path="/library" element={<Library />} />
          <Route path="/library/:calcId" element={<Library />} />
          <Route path="/quick-reference" element={<QuickReference />} />
          <Route path="/calc" element={<QuickCalcs />} />
          <Route path="/calc/:calcId" element={<QuickCalcs />} />
          <Route path="/data" element={<DataScreen />} />
          <Route path="/data/:key" element={<TableEditor />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
      <footer className="no-print mx-auto max-w-6xl px-4 pb-6 text-xs text-slate-500">Design aid only – see Settings for the full disclaimer.</footer>
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white sm:hidden">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `flex flex-1 flex-col items-center py-2 text-xs ${isActive ? 'text-blue-800' : 'text-slate-500'}`}>
            <span className="text-lg leading-none">{n.icon}</span>
            {n.label}
          </NavLink>
        ))}
      </nav>
      <DisclaimerGate />
    </div>
  );
}
