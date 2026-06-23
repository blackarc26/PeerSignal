import { useEffect, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { FilterProvider } from './context/FilterContext';
import { DataProvider } from './context/DataContext';
import { SettingsProvider } from './context/SettingsContext';
import Sidebar from './components/Sidebar';
import type { View } from './components/Sidebar';
import Header from './components/Header';
import Dashboard from './components/Dashboard';
import Settings from './components/Settings';
import History from './components/History';
import ResearchModal from './components/ResearchModal';
import { Menu } from 'lucide-react';
import './index.css';

export default function App() {
  const [view, setView] = useState<View>('dashboard');
  const [researchOpen, setResearchOpen] = useState(false);
  const [resumeJobId, setResumeJobId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Resume a run that's still going (e.g. after a refresh) so the tracker reappears.
  useEffect(() => {
    let id: string | null = null;
    try { id = localStorage.getItem('peersignal_job'); } catch { /* ignore */ }
    if (!id) return;
    fetch(`/api/research/status?id=${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && j.phase !== 'done' && j.phase !== 'error') { setResumeJobId(id); setResearchOpen(true); }
        else { try { localStorage.removeItem('peersignal_job'); } catch { /* ignore */ } }
      })
      .catch(() => {});
  }, []);

  const closeResearch = () => { setResearchOpen(false); setResumeJobId(null); };

  return (
    <ThemeProvider>
      <SettingsProvider>
        <DataProvider>
          <FilterProvider>
            <ResearchModal open={researchOpen} onClose={closeResearch} resumeJobId={resumeJobId} />
            <div className="flex min-h-screen">
              {sidebarOpen && (
                <Sidebar view={view} onView={setView} onNewResearch={() => setResearchOpen(true)} onCollapse={() => setSidebarOpen(false)} />
              )}
              {!sidebarOpen && (
                <button
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open menu"
                  className="fixed left-4 top-4 z-40 rounded-xl bg-gradient-to-br from-neon-cyan to-neon-magenta p-2.5 text-white shadow-lg hover:opacity-90"
                >
                  <Menu className="h-5 w-5" />
                </button>
              )}
              <div className={`flex-1 min-w-0 ${!sidebarOpen ? 'pl-16' : ''}`}>
                {view === 'dashboard' ? (
                  <>
                    <Header />
                    <Dashboard />
                  </>
                ) : view === 'history' ? (
                  <History onOpened={() => setView('dashboard')} />
                ) : (
                  <Settings />
                )}
              </div>
            </div>
          </FilterProvider>
        </DataProvider>
      </SettingsProvider>
    </ThemeProvider>
  );
}
