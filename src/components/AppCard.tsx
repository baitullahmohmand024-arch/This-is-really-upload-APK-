import { ArrowUpRight, Download } from 'lucide-react';
import type { AppRecord } from '../types';
import { formatBytes } from '../lib/api';
import { AppIcon } from './AppIcon';

interface AppCardProps {
  app: AppRecord;
  onOpen: (slug: string) => void;
  onDownload: (app: AppRecord) => void;
  downloading?: boolean;
  featuredStyle?: boolean;
}

export function AppCard({ app, onOpen, onDownload, downloading = false, featuredStyle = false }: AppCardProps) {
  return (
    <article
      className={`glass-panel group flex h-full flex-col justify-between rounded-2xl p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#936D1D]/40 dark:hover:border-[#D9AF52]/40 ${
        featuredStyle ? 'dark:bg-[#0F1E3A]/80' : ''
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-4">
          <button
            type="button"
            onClick={() => onOpen(app.slug)}
            className="cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AF52]"
            aria-label={`Open ${app.name}`}
          >
            <AppIcon src={app.iconUrl} alt={`${app.name} icon`} size="md" />
          </button>

          <button
            type="button"
            onClick={() => onOpen(app.slug)}
            aria-label={`View ${app.name} details`}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#525E70] transition-colors hover:bg-[#0D1930]/5 hover:text-[#0D1930] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpen(app.slug)}
          className="mt-5 block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9AF52]"
        >
          <h3 className="font-display line-clamp-1 text-lg font-semibold tracking-tight text-[#0D1930] transition-colors group-hover:text-[#936D1D] dark:text-white dark:group-hover:text-[#E7C878]">
            {app.name}
          </h3>
        </button>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525E70] dark:text-slate-400">
          <span className="font-mono tabular-nums">v{app.version}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formatBytes(app.fileSize)}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {app.downloads} {app.downloads === 1 ? 'download' : 'downloads'}
          </span>
        </div>

        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[#4B5565] dark:text-slate-300">
          {app.shortDescription}
        </p>
      </div>

      <div className="mt-6 flex items-center gap-2.5 pt-4 border-t border-[#0D1930]/8 dark:border-white/8">
        <button
          type="button"
          onClick={() => onDownload(app)}
          disabled={downloading}
          className="gold-btn inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{downloading ? 'Starting...' : 'Download APK'}</span>
        </button>
        <button
          type="button"
          onClick={() => onOpen(app.slug)}
          className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-[#0D1930]/12 bg-white px-3.5 text-xs font-semibold text-[#0D1930] transition-colors hover:border-[#936D1D]/45 hover:text-[#936D1D] dark:border-white/12 dark:bg-white/5 dark:text-white dark:hover:border-[#D9AF52]/45 dark:hover:text-[#E7C878] whitespace-nowrap shrink-0"
        >
          Details
        </button>
      </div>
    </article>
  );
}
