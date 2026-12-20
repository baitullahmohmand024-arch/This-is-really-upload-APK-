import { useCallback, useEffect, useState } from 'react';
import type { AppRecord } from './types';
import { fetchAppBySlug, fetchPublicApps, triggerAppDownload } from './lib/api';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { AppDetailPage } from './pages/AppDetailPage';
import { AdminPage } from './pages/AdminPage';
import { InfoPage } from './pages/InfoPage';

const THEME_STORAGE_KEY = 'bm_apps_theme';

function matchAppSlug(pathname: string): string | null {
  const match = pathname.match(/^\/apps\/([^/]+)\/?$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light') return false;
      if (saved === 'dark') return true;
    } catch {
      // Ignore storage access errors.
    }
    return true; // Default to BM Apps dark navy & gold theme.
  });

  const [apps, setApps] = useState<AppRecord[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [appsError, setAppsError] = useState('');

  const [detailApp, setDetailApp] = useState<AppRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');

  const [downloadingSlug, setDownloadingSlug] = useState<string | null>(null);

  const activeAppSlug = matchAppSlug(pathname);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage access errors.
    }
  }, [isDark]);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    setDetailError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const refreshApps = useCallback(async () => {
    setLoadingApps(true);
    setAppsError('');
    try {
      const list = await fetchPublicApps();
      setApps(list);
    } catch (err) {
      setAppsError(err instanceof Error ? err.message : 'Unable to load applications.');
    } finally {
      setLoadingApps(false);
    }
  }, []);

  useEffect(() => {
    void refreshApps();
  }, [refreshApps]);

  useEffect(() => {
    if (!activeAppSlug) {
      setDetailApp(null);
      setDetailError('');
      return;
    }

    let cancelled = false;
    setLoadingDetail(true);
    setDetailError('');

    fetchAppBySlug(activeAppSlug)
      .then((found) => {
        if (!cancelled) {
          setDetailApp(found);
          setLoadingDetail(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDetailApp(null);
          setDetailError(err instanceof Error ? err.message : 'Unable to load application.');
          setLoadingDetail(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeAppSlug]);

  const handleDownload = async (app: AppRecord) => {
    setDownloadingSlug(app.slug);
    setAppsError('');
    setDetailError('');
    try {
      const result = await triggerAppDownload(app.slug);
      setApps((prev) =>
        prev.map((item) => (item.slug === app.slug ? { ...item, downloads: result.downloads } : item))
      );
      setDetailApp((prev) =>
        prev && prev.slug === app.slug ? { ...prev, downloads: result.downloads } : prev
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Download failed. Please try again.';
      if (activeAppSlug) setDetailError(msg);
      else setAppsError(msg);
    } finally {
      setDownloadingSlug(null);
    }
  };

  let content = (
    <HomePage
      apps={apps}
      loading={loadingApps}
      error={appsError}
      downloadingSlug={downloadingSlug}
      onOpenApp={(slug) => navigate(`/apps/${encodeURIComponent(slug)}`)}
      onDownloadApp={(app) => void handleDownload(app)}
      onNavigate={navigate}
    />
  );

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    content = (
      <AdminPage
        onNavigate={navigate}
        onCatalogChanged={() => {
          void refreshApps();
        }}
      />
    );
  } else if (activeAppSlug) {
    content = (
      <AppDetailPage
        app={detailApp}
        loading={loadingDetail}
        error={detailError}
        downloading={downloadingSlug === activeAppSlug}
        onDownload={(app) => void handleDownload(app)}
        onBack={() => navigate('/')}
      />
    );
  } else if (pathname === '/about') {
    content = <InfoPage section="about" onBack={() => navigate('/')} />;
  } else if (pathname === '/contact') {
    content = <InfoPage section="contact" onBack={() => navigate('/')} />;
  } else if (pathname === '/privacy') {
    content = <InfoPage section="privacy" onBack={() => navigate('/')} />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7FA] text-[#0D1930] transition-colors duration-200 dark:bg-[#071022] dark:text-white">
      <Navbar
        pathname={pathname}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onNavigate={navigate}
      />
      <main className="flex-1">{content}</main>
      <Footer onNavigate={navigate} />
    </div>
  );
}
