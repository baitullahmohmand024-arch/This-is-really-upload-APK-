import { useState } from 'react';
import { ArrowLeft, Check, ChevronDown, Copy, Download, Share2 } from 'lucide-react';
import type { ApkRecord, HostMode } from '../types';
import { formatBytes, formatShortDate, getDownloadUrl, getShareUrl } from '../lib/api';
import { QrCode } from './QrCode';

interface DownloadViewProps {
  app: ApkRecord | null;
  loading: boolean;
  mode: HostMode;
  onBackHome: () => void;
  onDownloaded?: () => void;
}

export function DownloadView({ app, loading, mode, onBackHome, onDownloaded }: DownloadViewProps) {
  const [copied, setCopied] = useState(false);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const shareUrl = app ? getShareUrl(app.id) : '';
  const downloadHref = app ? getDownloadUrl(app, mode) : '#';

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts.
    }
  };

  const handleShare = async () => {
    if (!app || !shareUrl) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: app.name, text: `Download ${app.name}`, url: shareUrl });
        return;
      } catch {
        // User cancelled or share failed; fall through to copy.
      }
    }
    await handleCopy();
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#111827]">
      <header className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-5 sm:px-6">
          <button
            type="button"
            onClick={onBackHome}
            className="font-display cursor-pointer text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
          >
            DropAPK
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-[#525B6C] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Upload APK</span>
          </button>
        </div>
      </header>

      <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-lg flex-col justify-center px-5 py-12 sm:px-6">
        {loading ? (
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-8 text-center">
            <div className="mx-auto mb-5 h-16 w-16 animate-pulse rounded-2xl bg-[#EEF0F3]" />
            <div className="mx-auto h-7 w-48 animate-pulse rounded-lg bg-[#EEF0F3]" />
            <div className="mx-auto mt-3 h-4 w-36 animate-pulse rounded bg-[#EEF0F3]" />
            <div className="mt-8 h-14 w-full animate-pulse rounded-xl bg-[#EEF0F3]" />
          </div>
        ) : !app ? (
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-8 text-center">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#111827]">
              Link not found
            </h1>
            <p className="mt-2 text-sm text-[#525B6C]">
              This APK may have been deleted or the link might be incomplete.
            </p>
            <button
              type="button"
              onClick={onBackHome}
              className="mt-6 inline-flex h-12 cursor-pointer items-center justify-center rounded-xl bg-[#0F7A52] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0B6141] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
            >
              Go to DropAPK
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-7 sm:p-9">
            <div className="flex flex-col items-center text-center">
              <div className="mb-5 flex h-18 w-18 items-center justify-center rounded-2xl bg-[#0F7A52]/10 text-[#0F7A52]">
                <svg
                  viewBox="0 0 24 24"
                  className="h-9 w-9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 10v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
                  <path d="M8 10a4 4 0 0 1 8 0" />
                  <path d="M9.5 4.5 11 6.5" />
                  <path d="M14.5 4.5 13 6.5" />
                  <path d="M3 11v4" />
                  <path d="M21 11v4" />
                </svg>
              </div>

              <h1 className="font-display text-balance text-3xl font-semibold tracking-tight text-[#111827]">
                {app.name}
              </h1>

              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-[#525B6C]">
                <span className="font-mono tabular-nums">{formatBytes(app.size)}</span>
                <span aria-hidden="true">·</span>
                <span>Android APK</span>
                {app.uploadedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatShortDate(app.uploadedAt)}</span>
                  </>
                )}
              </div>

              <p className="mt-1 max-w-full truncate font-mono text-xs text-[#525B6C]">
                {app.fileName}
              </p>
            </div>

            <a
              href={downloadHref}
              download={app.fileName}
              onClick={() => {
                if (onDownloaded) {
                  window.setTimeout(onDownloaded, 400);
                }
              }}
              className="mt-8 flex h-14 w-full items-center justify-center gap-2.5 rounded-xl bg-[#0F7A52] px-6 text-base font-semibold text-white transition-colors hover:bg-[#0B6141] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
            >
              <Download className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">Download APK</span>
            </a>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] bg-white px-4 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F7F8FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
              >
                {copied ? <Check className="h-4 w-4 text-[#0F7A52]" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                <span className="whitespace-nowrap">{copied ? 'Copied' : 'Copy link'}</span>
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] bg-white px-4 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F7F8FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                <span className="whitespace-nowrap">Share</span>
              </button>
            </div>

            <div className="mt-6 border-t border-[#E4E7EC] pt-5">
              <button
                type="button"
                onClick={() => setShowInstallHelp((prev) => !prev)}
                className="flex w-full cursor-pointer items-center justify-between text-left text-sm font-medium text-[#111827] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
              >
                <span>How to install on Android</span>
                <ChevronDown
                  className={`h-4 w-4 text-[#525B6C] transition-transform ${showInstallHelp ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {showInstallHelp && (
                <ol className="mt-3 space-y-2 text-sm leading-relaxed text-[#525B6C]">
                  <li>1. Tap Download APK and wait for the file to finish.</li>
                  <li>2. Open the downloaded file from your notification bar or Files app.</li>
                  <li>3. If Android asks, allow installing from your browser and tap Install.</li>
                </ol>
              )}

              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setShowQr((prev) => !prev)}
                  className="cursor-pointer text-xs font-medium text-[#525B6C] underline underline-offset-4 transition-colors hover:text-[#111827]"
                >
                  {showQr ? 'Hide QR code' : 'Show QR code for another phone'}
                </button>
                {showQr && (
                  <div className="mt-4 flex justify-center">
                    <QrCode value={shareUrl} size={160} label={`QR code to download ${app.name}`} />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
