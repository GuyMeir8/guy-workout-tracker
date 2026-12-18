import { useEffect } from 'react';
import { HashRouter, Route, Routes } from 'react-router';
import { BottomNav } from './components/BottomNav';
import { useSettings } from './hooks/useAppData';
import { TodayScreen } from './screens/TodayScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { ComingSoon } from './screens/ComingSoon';

/** Applies the chosen theme to <html> and the browser's theme colour. */
function useTheme() {
  const theme = useSettings()?.theme ?? 'dark';
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#0b0b0f' : '#f6f6f7');
  }, [theme]);
}

export function App() {
  useTheme();
  return (
    // Hash routing works on GitHub Pages without server rewrites.
    <HashRouter>
      <main
        className="mx-auto max-w-md px-5 pb-28"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 2rem)' }}
      >
        <Routes>
          <Route path="/" element={<TodayScreen />} />
          <Route path="/history" element={<ComingSoon title="History" phase={4} />} />
          <Route path="/progress" element={<ComingSoon title="Progress" phase={5} />} />
          <Route path="/settings" element={<SettingsScreen />} />
        </Routes>
      </main>
      <BottomNav />
    </HashRouter>
  );
}
