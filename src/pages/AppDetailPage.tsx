import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  Share2,
  ShieldAlert,
} from 'lucide-react';
import type { AppRecord } from '../types';
import { formatBytes, formatDate, getAppShareUrl } from '../lib/api';
import { AppIcon } from '../components/AppIcon';
import { QrCode } from '../components/QrCode';

interface AppDetailPageProps {
  app: AppRecord | null;
  loading: boolean;
  error: string;
  downloading: boolean;
  onDownload: (app: AppRecord) => void;
  onBack: () => void;
}

export function AppDetailPage({
  app,
  loading,
  error,
  downloading,
  onDownload,
  onBack,
}: AppDetailPageProps) {
  const [copied, setCopied] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const shareUrl = app ? getAppShareUrl(app.slug) : '';

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  const handleShare = async () => {
    if (!app || !shareUrl) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${app.name} — BM Apps`,
          text: app.shortDescription,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copying the share link.
      }
    }
    await handleCopy();
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 sm:px-6 lg:py-12">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-medium text-[#4B5565] transition-colors hover:bg-[#0D1930]/5 hover:text-[#0D1930] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to all apps</span>
      </button>

      {loading ? (
        <div className="glass-panel rounded-3xl p-8 sm:p-10">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="h-24 w-24 animate-pulse rounded-3xl bg-[#0D1930]/10 dark:bg-white/10" />
            <div className="flex-1 space-y-3">
              <div className="h-8 w-56 animate-pulse rounded bg-[#0D1930]/10 dark:bg-white/10" />
              <div className="h-4 w-72 animate-pulse rounded bg-[#0D1930]/10 dark:bg-white/10" />
            </div>
          </div>
          <div className="mt-8 h-14 w-full animate-pulse rounded-2xl bg-[#0D1930]/10 dark:bg-white/10" />
        </div>
      ) : !app ? (
        <div className="glass-panel rounded-3xl p-10 text-center">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0D1930] dark:text-white">
            Application not found
          </h1>
          <p className="mt-3 text-sm text-[#4B5565] dark:text-slate-300">
            {error || 'This application may have been removed or the URL might be incorrect.'}
          </p>
          <button
            type="button"
            onClick={onBack}
            className="gold-btn mt-7 inline-flex h-12 cursor-pointer items-center justify-center rounded-xl px-6 text-sm font-semibold transition-all"
          >
            Browse BM Apps
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Main application card */}
          <div className="glass-panel rounded-3xl p-7 sm:p-10">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <AppIcon src={app.iconUrl} alt={`${app.name} icon`} size="xl" />
                <div>
                  <h1 className="font-display text-balance text-3xl font-bold tracking-tight text-[#0D1930] dark:text-white sm:text-4xl">
                    {app.name}
                  </h1>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#4B5565] dark:text-slate-300">
                    {app.shortDescription}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#525E70] dark:text-slate-400">
                    <span className="font-mono font-medium text-[#936D1D] tabular-nums dark:text-[#E7C878]">
                      Version {app.version}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatBytes(app.fileSize)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {app.downloads} {app.downloads === 1 ? 'download' : 'downloads'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {/* Primary download action & share controls */}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => onDownload(app)}
                disabled={downloading}
                className="gold-btn flex h-14 flex-1 cursor-pointer items-center justify-center gap-2.5 rounded-2xl px-6 text-base font-bold transition-all disabled:cursor-not-allowed disabled:opacity-65"
              >
                <Download className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{downloading ? 'Preparing APK...' : 'Download APK'}</span>
              </button>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex h-14 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#0D1930]/12 bg-white px-5 text-sm font-semibold text-[#0D1930] transition-colors hover:border-[#936D1D]/50 hover:text-[#936D1D] dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:border-[#D9AF52]/50 dark:hover:text-[#E7C878] sm:flex-none whitespace-nowrap"
                >
                  {copied ? <Check className="h-4 w-4 text-[#936D1D] dark:text-[#E7C878]" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                  <span>{copied ? 'Copied' : 'Copy link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="inline-flex h-14 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#0D1930]/12 bg-white px-5 text-sm font-semibold text-[#0D1930] transition-colors hover:border-[#936D1D]/50 hover:text-[#936D1D] dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:border-[#D9AF52]/50 dark:hover:text-[#E7C878] sm:flex-none whitespace-nowrap"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  <span>Share</span>
                </button>
              </div>
            </div>

            {/* Metadata grid */}
            <dl className="mt-8 grid grid-cols-2 gap-6 border-t border-[#0D1930]/10 pt-7 dark:border-white/10 sm:grid-cols-4">
              <div>
                <dt className="text-xs text-[#525E70] dark:text-slate-400">Version</dt>
                <dd className="mt-1 font-mono text-sm font-medium text-[#0D1930] tabular-nums dark:text-white">
                  {app.version}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525E70] dark:text-slate-400">File size</dt>
                <dd className="mt-1 font-mono text-sm font-medium text-[#0D1930] tabular-nums dark:text-white">
                  {formatBytes(app.fileSize)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525E70] dark:text-slate-400">Compatibility</dt>
                <dd className="mt-1 text-sm font-medium text-[#0D1930] dark:text-white">
                  {app.androidRequirement}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#525E70] dark:text-slate-400">Last updated</dt>
                <dd className="mt-1 text-sm font-medium text-[#0D1930] tabular-nums dark:text-white">
                  {formatDate(app.updatedAt)}
                </dd>
              </div>
            </dl>

            {/* Full description */}
            <div className="mt-8 border-t border-[#0D1930]/10 pt-7 dark:border-white/10">
              <h2 className="font-display text-xl font-semibold tracking-tight text-[#0D1930] dark:text-white">
                About this app
              </h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#4B5565] dark:text-slate-300">
                {app.description}
              </p>
            </div>

            {/* Expandable install instructions & QR code */}
            <div className="mt-8 border-t border-[#0D1930]/10 pt-6 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setShowInstallGuide((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#0D1930] hover:text-[#936D1D] dark:text-white dark:hover:text-[#E7C878]"
                >
                  <span>How to install on Android</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${showInstallGuide ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setShowQr((prev) => !prev)}
                  className="cursor-pointer text-xs font-medium text-[#525E70] underline underline-offset-4 hover:text-[#0D1930] dark:text-slate-400 dark:hover:text-white"
                >
                  {showQr ? 'Hide QR code' : 'Scan QR code on phone'}
                </button>
              </div>

              {showInstallGuide && (
                <ol className="mt-4 space-y-2 text-sm leading-relaxed text-[#4B5565] dark:text-slate-300">
                  <li>1. Tap Download APK above and wait until the download completes.</li>
                  <li>2. Open the downloaded file from your browser notifications or Files app.</li>
                  <li>3. If prompted, allow installation from your browser for this app, then tap Install.</li>
                </ol>
              )}

              {showQr && (
                <div className="mt-5 flex justify-center sm:justify-start">
                  <QrCode value={shareUrl} size={156} label={`QR code for ${app.name}`} />
                </div>
              )}
            </div>
          </div>

          {/* Safety notice */}
          <div className="glass-panel flex items-start gap-4 rounded-2xl p-6">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#936D1D] dark:text-[#E7C878]" aria-hidden="true" />
            <div>
              <h3 className="font-display text-sm font-semibold text-[#0D1930] dark:text-white">
                Safety Notice
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[#4B5565] dark:text-slate-300">
                Android APK files install outside Google Play. Only download and install applications from sources and publishers you personally know and trust. Verify the app name and version before installing.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
