import { useMemo, useState } from 'react';
import { ArrowRight, Search, ShieldCheck, X } from 'lucide-react';
import type { AppRecord } from '../types';
import { HERO_BACKDROP_SRC } from '../lib/assets';
import { AppCard } from '../components/AppCard';

interface HomePageProps {
  apps: AppRecord[];
  loading: boolean;
  error: string;
  downloadingSlug: string | null;
  onOpenApp: (slug: string) => void;
  onDownloadApp: (app: AppRecord) => void;
  onNavigate: (path: string) => void;
}

export function HomePage({
  apps,
  loading,
  error,
  downloadingSlug,
  onOpenApp,
  onDownloadApp,
  onNavigate,
}: HomePageProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredApps = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return apps;
    return apps.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.slug.toLowerCase().includes(query) ||
        item.shortDescription.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.version.toLowerCase().includes(query)
    );
  }, [apps, searchQuery]);

  const featuredApps = useMemo(
    () => (searchQuery.trim() ? [] : apps.filter((item) => item.featured)),
    [apps, searchQuery]
  );

  const latestApps = filteredApps;

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6 lg:py-12">
      {/* Hero section with bespoke dark navy & gold glass backdrop */}
      <section className="relative overflow-hidden rounded-3xl border border-[#0D1930]/15 bg-[#071022] text-white dark:border-white/12">
        <img
          src={HERO_BACKDROP_SRC}
          alt="BM Apps architectural dark navy glass showcase"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-right opacity-85"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#071022] via-[#071022]/88 to-[#071022]/30"
        />

        <div className="relative z-10 px-7 py-12 sm:px-12 sm:py-16 lg:max-w-2xl lg:py-20">
          <p className="text-xs font-medium tracking-wide text-[#E7C878]">
            Your Apps. One Place.
          </p>
          <h1 className="font-display text-balance mt-3 text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
            Discover Our Apps
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-300">
            Browse verified Android APK releases published directly from BM Apps. Every app includes version details, file size, and a direct download link for your phone.
          </p>

          {/* Search applications */}
          <div className="mt-8 max-w-md">
            <label htmlFor="app-search" className="sr-only">
              Search applications
            </label>
            <div className="flex items-center gap-2 rounded-2xl border border-white/18 bg-[#0D1930]/85 px-4 backdrop-blur-md transition-colors focus-within:border-[#D9AF52]">
              <Search className="h-4 w-4 shrink-0 text-[#E7C878]" aria-hidden="true" />
              <input
                id="app-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search applications by name or version..."
                className="h-12 w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="cursor-pointer rounded-md p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-6 text-xs text-slate-300">
            <span className="tabular-nums">
              {apps.length} {apps.length === 1 ? 'application' : 'applications'} published
            </span>
            <span aria-hidden="true">·</span>
            <span>Direct Android APK downloads</span>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-8 rounded-2xl border border-red-500/30 bg-red-500/10 px-5 py-4 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Featured applications */}
      {!loading && featuredApps.length > 0 && (
        <section id="featured" className="mt-14">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#936D1D] dark:text-[#E7C878]">Curated selection</p>
              <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#0D1930] dark:text-white sm:text-3xl">
                Featured Applications
              </h2>
            </div>
            <span className="text-sm text-[#525E70] tabular-nums dark:text-slate-400">
              {featuredApps.length} {featuredApps.length === 1 ? 'app' : 'apps'}
            </span>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredApps.map((app) => (
              <AppCard
                key={`featured-${app.id}`}
                app={app}
                featuredStyle
                downloading={downloadingSlug === app.slug}
                onOpen={onOpenApp}
                onDownload={onDownloadApp}
              />
            ))}
          </div>
        </section>
      )}

      {/* Latest uploads / Search results */}
      <section id="apps" className="mt-14">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#936D1D] dark:text-[#E7C878]">
              {searchQuery.trim() ? 'Search results' : 'Release catalog'}
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#0D1930] dark:text-white sm:text-3xl">
              {searchQuery.trim() ? `Matches for “${searchQuery.trim()}”` : 'Latest Uploads'}
            </h2>
          </div>
          {!loading && latestApps.length > 0 && (
            <span className="text-sm text-[#525E70] tabular-nums dark:text-slate-400">
              {latestApps.length} {latestApps.length === 1 ? 'app' : 'apps'}
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <div key={index} className="glass-panel rounded-2xl p-6">
                <div className="h-14 w-14 animate-pulse rounded-2xl bg-[#0D1930]/10 dark:bg-white/10" />
                <div className="mt-5 h-5 w-40 animate-pulse rounded bg-[#0D1930]/10 dark:bg-white/10" />
                <div className="mt-2 h-3 w-32 animate-pulse rounded bg-[#0D1930]/10 dark:bg-white/10" />
                <div className="mt-4 h-10 w-full animate-pulse rounded bg-[#0D1930]/10 dark:bg-white/10" />
                <div className="mt-6 h-10 w-full animate-pulse rounded-xl bg-[#0D1930]/10 dark:bg-white/10" />
              </div>
            ))}
          </div>
        ) : latestApps.length === 0 ? (
          <div className="glass-panel rounded-3xl px-6 py-16 text-center sm:px-10">
            <h3 className="font-display text-2xl font-semibold tracking-tight text-[#0D1930] dark:text-white">
              {searchQuery.trim() ? 'No matching applications found' : 'No applications published yet'}
            </h3>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#4B5565] dark:text-slate-300">
              {searchQuery.trim()
                ? 'Try a different app name, keyword, or version number.'
                : 'BM Apps is ready. Sign in to the administrator dashboard to upload your first Android APK release and generate its public download link.'}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {searchQuery.trim() ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="gold-btn inline-flex h-11 cursor-pointer items-center justify-center rounded-xl px-6 text-sm font-semibold transition-all"
                >
                  Clear search
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('/admin')}
                  className="gold-btn inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-6 text-sm font-semibold transition-all"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Open Admin Dashboard</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {latestApps.map((app) => (
              <AppCard
                key={app.id}
                app={app}
                downloading={downloadingSlug === app.slug}
                onOpen={onOpenApp}
                onDownload={onDownloadApp}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
