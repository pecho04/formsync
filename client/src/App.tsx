import { useEffect, useRef, useState } from 'react';
import { BrowserRouter, Routes, Route, useNavigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { ClientsPage } from './pages/Clients';
import { ClientDetail } from './pages/ClientDetail';
import { CasesPage } from './pages/Cases';
import { CaseDetail } from './pages/CaseDetail';
import { TemplatesPage } from './pages/Templates';
import { SettingsPage } from './pages/Settings';
import { BulkCreatePage } from './pages/BulkCreate';
import { StatsPage } from './pages/Stats';
import { ToastProvider } from './components/Toast';
import { AppSettingsProvider } from './context/AppSettingsContext';
import { StagesProvider } from './context/StagesContext';
import { ShortcutsModal } from './components/ShortcutsModal';

function KeyboardShortcuts() {
  const navigate = useNavigate();
  const [showShortcuts, setShowShortcuts] = useState(false);
  const gPending = useRef(false);
  const gTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key;

      if (gPending.current) {
        gPending.current = false;
        if (gTimer.current) clearTimeout(gTimer.current);
        if (key === 'd') { e.preventDefault(); navigate('/'); return; }
        if (key === 'c') { e.preventDefault(); navigate('/cases'); return; }
        if (key === 'k') { e.preventDefault(); navigate('/clients'); return; }
        return;
      }

      if (key === '?') {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }

      if (key === 'Escape') {
        setShowShortcuts(false);
        return;
      }

      if (key === 'g') {
        e.preventDefault();
        gPending.current = true;
        gTimer.current = setTimeout(() => { gPending.current = false; }, 1000);
        return;
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [navigate]);

  return showShortcuts ? <ShortcutsModal onClose={() => setShowShortcuts(false)} /> : null;
}

export default function App() {
  return (
    <AppSettingsProvider>
      <StagesProvider>
      <ToastProvider>
        <BrowserRouter>
          <KeyboardShortcuts />
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="/clients" element={<ClientsPage />} />
              <Route path="/clients/:id" element={<ClientDetail />} />
              <Route path="/cases" element={<CasesPage />} />
              <Route path="/cases/:id" element={<CaseDetail />} />
              <Route path="/templates" element={<TemplatesPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/bulk-create" element={<BulkCreatePage />} />
              <Route path="/stats" element={<StatsPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
      </StagesProvider>
    </AppSettingsProvider>
  );
}
