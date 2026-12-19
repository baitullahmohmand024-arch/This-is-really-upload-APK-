import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ApkRecord, HostMode } from './types';
import {
  deleteApk,
  formatBytes,
  formatShortDate,
  getDeleteToken,
  getDownloadUrl,
  getShareUrl,
  loadApps,
  loadSingleApp,
  prettyAppNameFromFile,
  uploadApkFile,
} from './lib/api';
import { DownloadView } from './components/DownloadView';
import { FriendPhonePreview } from './components/FriendPhonePreview';
import { QrCode } from './components/QrCode';
import { VercelGuideModal } from './components/VercelGuideModal';

function getRouteDownloadId(pathname: string): string | null {
  const match = pathname.match(/^\/d\/([^/]+)\/?$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [mode, setMode] = useState<HostMode>('server');
  const [apps, setApps] = useState<ApkRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const [downloadApp, setDownloadApp] = useState<ApkRecord | null>(null);
  const [loadingDownload, setLoadingDownload] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [appName, setAppName] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const [uploadedResult, setUploadedResult] = useState<ApkRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const routeDownloadId = getRouteDownloadId(pathname);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshApps = useCallback(async () => {
    const result = await loadApps();
    setMode(result.mode);
    setApps(result.apps);
    setLoadingList(false);
    return result;
  }, []);

  useEffect(() => {
    void refreshApps();
  }, [refreshApps]);

  useEffect(() => {
    if (!routeDownloadId) {
      setDownloadApp(null);
      return;
    }

    let cancelled = false;
    setLoadingDownload(true);

    (async () => {
      const current = await loadApps();
      if (cancelled) return;
      setMode(current.mode);
      setApps(current.apps);
      setLoadingList(false);
      const found =
        current.apps.find((item) => item.id === routeDownloadId) ||
        (await loadSingleApp(routeDownloadId, current.mode));
      if (!cancelled) {
        setDownloadApp(found);
        setLoadingDownload(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [routeDownloadId]);

  const handlePickFile = (file: File | null) => {
    setErrorMsg('');
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      setErrorMsg('Please choose an Android .apk file.');
      return;
    }
    if (file.size === 0) {
      setErrorMsg('This file is empty. Please pick a valid .apk file.');
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      setErrorMsg('File is over 200 MB. For larger APKs, use GitHub & Vercel.');
      return;
    }
    setSelectedFile(file);
    setUploadedResult(null);
    setAppName(prettyAppNameFromFile(file.name));
  };

  const handleUpload = async () => {
    if (!selectedFile || uploading) return;
    if (mode === 'static') {
      setGuideOpen(true);
      return;
    }
    setErrorMsg('');
    setUploading(true);
    setProgress(0);

    try {
      const finalName = appName.trim() || prettyAppNameFromFile(selectedFile.name);
      const response = await uploadApkFile(selectedFile, finalName, setProgress);
      setUploadedResult(response.app);
      setSelectedFile(null);
      setAppName('');
      await refreshApps();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const copyLink = async (id: string) => {
    try {
      await navigator.clipboard.writeText(getShareUrl(id));
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  const shareLink = async (record: ApkRecord) => {
    const url = getShareUrl(record.id);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: record.name,
          text: `Download ${record.name}`,
          url,
        });
        return;
      } catch {
        // Fallback to copy.
      }
    }
    await copyLink(record.id);
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setErrorMsg('');
    try {
      await deleteApk(id);
      if (uploadedResult?.id === id) {
        setUploadedResult(null);
      }
      await refreshApps();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete this APK.');
    } finally {
      setDeletingId(null);
    }
  };

  const triggerFilePicker = () => {
    if (mode === 'static') {
      setGuideOpen(true);
      return;
    }
    fileInputRef.current?.click();
  };

  const resetToUpload = () => {
    setUploadedResult(null);
    setSelectedFile(null);
    setAppName('');
    setProgress(0);
    setErrorMsg('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  if (routeDownloadId) {
    return (
      <DownloadView
        app={downloadApp}
        loading={loadingDownload}
        mode={mode}
        onBackHome={() => navigate('/')}
        onDownloaded={() => {
          void refreshApps();
        }}
      />
    );
  }

  const previewName = uploadedResult
    ? uploadedResult.name
    : selectedFile
      ? appName || prettyAppNameFromFile(selectedFile.name)
      : apps[0]?.name || 'Your Android App';
  const previewFileName = uploadedResult
    ? uploadedResult.fileName
    : selectedFile
      ? selectedFile.name
      : apps[0]?.fileName || 'my-app-release.apk';
  const previewSize = uploadedResult
    ? uploadedResult.size
    : selectedFile
      ? selectedFile.size
      : apps[0]?.size ?? null;
  const previewTargetId = uploadedResult?.id || (!selectedFile ? apps[0]?.id : undefined);

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#111827]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".apk,application/vnd.android.package-archive"
        className="hidden"
        onChange={(event) => handlePickFile(event.target.files?.[0] || null)}
      />

      {/* Top Bar Contract: Brand — Nav Links — 1 Primary Action */}
      <header className="sticky top-0 z-30 border-b border-[#E4E7EC] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-8 px-5 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display cursor-pointer text-xl font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
          >
            DropAPK
          </button>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#525B6C] md:flex">
            <a
              href="#upload"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#111827] hover:underline underline-offset-4"
            >
              Upload
            </a>
            <a
              href="#apps"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#111827] hover:underline underline-offset-4"
            >
              My APKs
            </a>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-[#111827] hover:underline underline-offset-4"
            >
              GitHub &amp; Vercel
            </button>
          </nav>

          <button
            type="button"
            onClick={triggerFilePicker}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#0F7A52] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B6141] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{mode === 'static' ? 'Add APK' : 'Upload APK'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-6 lg:py-14">
        {/* Hero 2-column balanced split */}
        <section id="upload" className="grid items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-7">
            <div>
              <h1 className="font-display text-balance text-4xl font-semibold tracking-tight text-[#111827] sm:text-5xl">
                Upload an APK. Send the link.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-[#525B6C]">
                Drop your Android app file here, copy the link, and send it to a friend. They open it on their phone and tap download.
              </p>
            </div>

            <div className="mt-8 flex-1">
              {uploadedResult ? (
                <div className="flex h-full flex-col justify-between rounded-2xl border border-[#E4E7EC] bg-white p-6 sm:p-8">
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#0F7A52]">Ready to share</p>
                        <h2 className="font-display mt-1 truncate text-2xl font-semibold tracking-tight text-[#111827]">
                          {uploadedResult.name}
                        </h2>
                        <p className="mt-1 font-mono text-xs text-[#525B6C] tabular-nums">
                          {formatBytes(uploadedResult.size)} · {uploadedResult.fileName}
                        </p>
                      </div>
                      <QrCode
                        value={getShareUrl(uploadedResult.id)}
                        size={96}
                        label={`QR code for ${uploadedResult.name}`}
                      />
                    </div>

                    <div className="mt-6 flex items-center gap-2 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] p-2">
                      <input
                        type="text"
                        readOnly
                        value={getShareUrl(uploadedResult.id)}
                        aria-label="Shareable download link"
                        className="min-w-0 flex-1 bg-transparent px-2 font-mono text-sm text-[#111827] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void copyLink(uploadedResult.id)}
                        className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F7A52] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B6141] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
                      >
                        {copiedId === uploadedResult.id ? (
                          <>
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" aria-hidden="true" />
                            <span>Copy link</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#E4E7EC] pt-5">
                    <button
                      type="button"
                      onClick={() => void shareLink(uploadedResult)}
                      className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-[#E4E7EC] bg-white px-4 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F7F8FA] whitespace-nowrap shrink-0"
                    >
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                      <span>Share link</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/d/${encodeURIComponent(uploadedResult.id)}`)}
                      className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-[#E4E7EC] bg-white px-4 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F7F8FA] whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      <span>Open download page</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetToUpload}
                      className="ml-auto cursor-pointer text-sm font-medium text-[#525B6C] underline underline-offset-4 transition-colors hover:text-[#111827] whitespace-nowrap shrink-0"
                    >
                      Upload another
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex h-full flex-col justify-between rounded-2xl border border-[#E4E7EC] bg-white p-6 sm:p-8">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={triggerFilePicker}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        triggerFilePicker();
                      }
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(event) => {
                      event.preventDefault();
                      setIsDragging(false);
                      handlePickFile(event.dataTransfer.files?.[0] || null);
                    }}
                    className={`flex min-h-[220px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-8 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52] ${
                      isDragging
                        ? 'border-[#0F7A52] bg-[#0F7A52]/5'
                        : selectedFile
                          ? 'border-[#0F7A52]/50 bg-[#0F7A52]/[0.03]'
                          : 'border-[#CBD2D9] bg-[#F7F8FA] hover:border-[#0F7A52]/60'
                    }`}
                  >
                    <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#0F7A52] border border-[#E4E7EC]">
                      <Upload className="h-5 w-5" aria-hidden="true" />
                    </div>

                    {selectedFile ? (
                      <>
                        <p className="font-display max-w-full truncate text-lg font-semibold text-[#111827]">
                          {selectedFile.name}
                        </p>
                        <p className="mt-1 font-mono text-xs text-[#525B6C] tabular-nums">
                          {formatBytes(selectedFile.size)} · Click to change file
                        </p>
                      </>
                    ) : mode === 'static' ? (
                      <>
                        <p className="font-display text-lg font-semibold text-[#111827]">
                          Add an APK via GitHub Releases
                        </p>
                        <p className="mt-1.5 max-w-sm text-sm text-[#525B6C]">
                          Click here for the quick 3-step generator to connect your APK to Vercel.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-display text-lg font-semibold text-[#111827]">
                          Drop your APK file here
                        </p>
                        <p className="mt-1.5 text-sm text-[#525B6C]">
                          or click to browse · .apk files up to 200 MB
                        </p>
                      </>
                    )}
                  </div>

                  {selectedFile && mode === 'server' && (
                    <div className="mt-5 space-y-4">
                      <div>
                        <label htmlFor="app-name-input" className="mb-1.5 block text-xs font-medium text-[#525B6C]">
                          App name shown to your friend
                        </label>
                        <input
                          id="app-name-input"
                          type="text"
                          value={appName}
                          onChange={(event) => setAppName(event.target.value)}
                          placeholder="My Android App"
                          maxLength={80}
                          className="h-11 w-full rounded-xl border border-[#E4E7EC] bg-white px-3.5 text-sm text-[#111827] focus:border-[#0F7A52] focus:outline-none"
                        />
                      </div>

                      {uploading && (
                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-xs text-[#525B6C]">
                            <span>Uploading APK</span>
                            <span className="font-mono tabular-nums">{progress}%</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#E4E7EC]">
                            <div
                              className="h-full rounded-full bg-[#0F7A52] transition-[width] duration-150"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleUpload()}
                        disabled={uploading}
                        className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0F7A52] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0B6141] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
                      >
                        <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{uploading ? `Uploading ${progress}%` : 'Upload and get share link'}</span>
                      </button>
                    </div>
                  )}

                  {errorMsg && (
                    <p className="mt-4 text-sm font-medium text-[#DC2626]" role="alert">
                      {errorMsg}
                    </p>
                  )}

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#525B6C]">
                    <span>Direct Android download · No sign-up</span>
                    <button
                      type="button"
                      onClick={() => setGuideOpen(true)}
                      className="cursor-pointer font-medium text-[#111827] underline underline-offset-4 hover:text-[#0F7A52]"
                    >
                      GitHub &amp; Vercel guide
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <FriendPhonePreview
              appName={previewName}
              fileName={previewFileName}
              size={previewSize}
              ready={Boolean(previewTargetId)}
              onOpenDownload={
                previewTargetId ? () => navigate(`/d/${encodeURIComponent(previewTargetId)}`) : undefined
              }
            />
          </div>
        </section>

        {/* Uploaded APKs section */}
        <section id="apps" className="mt-12 lg:mt-14">
          <div className="mb-4 flex items-end justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#111827]">
              Uploaded APKs
            </h2>
            {apps.length > 0 && (
              <span className="text-sm text-[#525B6C] tabular-nums">
                {apps.length} {apps.length === 1 ? 'file' : 'files'}
              </span>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white">
            {loadingList ? (
              <div className="divide-y divide-[#E4E7EC]">
                {[0, 1].map((key) => (
                  <div key={key} className="flex items-center justify-between gap-4 px-6 py-5">
                    <div className="space-y-2">
                      <div className="h-4 w-40 animate-pulse rounded bg-[#EEF0F3]" />
                      <div className="h-3 w-56 animate-pulse rounded bg-[#EEF0F3]" />
                    </div>
                    <div className="h-9 w-28 animate-pulse rounded-lg bg-[#EEF0F3]" />
                  </div>
                ))}
              </div>
            ) : apps.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="font-display text-lg font-semibold text-[#111827]">No APKs uploaded yet</p>
                <p className="mt-1.5 text-sm text-[#525B6C]">
                  {mode === 'static'
                    ? 'Add your first GitHub Release APK link to create a download page.'
                    : 'Upload your first .apk above to get a shareable download link.'}
                </p>
                <button
                  type="button"
                  onClick={triggerFilePicker}
                  className="mt-5 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#0F7A52] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0B6141]"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>{mode === 'static' ? 'Open GitHub & Vercel guide' : 'Choose APK file'}</span>
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#E4E7EC]">
                {apps.map((record) => {
                  const canDelete = mode === 'server' && Boolean(getDeleteToken(record.id));
                  const downloadHref = getDownloadUrl(record, mode);
                  return (
                    <li
                      key={record.id}
                      className="flex flex-col gap-4 px-5 py-4 transition-colors hover:bg-[#FAFBFD] sm:flex-row sm:items-center sm:justify-between sm:px-6"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => navigate(`/d/${encodeURIComponent(record.id)}`)}
                          className="font-display block max-w-full cursor-pointer truncate text-left text-base font-semibold text-[#111827] hover:text-[#0F7A52]"
                        >
                          {record.name}
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525B6C]">
                          <span className="font-mono tabular-nums">{formatBytes(record.size)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="max-w-[200px] truncate font-mono">{record.fileName}</span>
                          {record.uploadedAt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{formatShortDate(record.uploadedAt)}</span>
                            </>
                          )}
                          {mode === 'server' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {record.downloads} {record.downloads === 1 ? 'download' : 'downloads'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void copyLink(record.id)}
                          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] whitespace-nowrap shrink-0"
                        >
                          {copiedId === record.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#0F7A52]" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Copy link</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => navigate(`/d/${encodeURIComponent(record.id)}`)}
                          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] whitespace-nowrap shrink-0"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Open</span>
                        </button>

                        <a
                          href={downloadHref}
                          download={record.fileName}
                          onClick={() => window.setTimeout(() => void refreshApps(), 400)}
                          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0F7A52] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0B6141] whitespace-nowrap shrink-0"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Download</span>
                        </a>

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(record.id)}
                            disabled={deletingId === record.id}
                            aria-label={`Delete ${record.name}`}
                            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#525B6C] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#DC2626] disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E4E7EC] bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-xs text-[#525B6C] sm:px-6">
          <span className="font-display text-sm font-semibold text-[#111827]">DropAPK</span>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="cursor-pointer font-medium text-[#525B6C] transition-colors hover:text-[#111827]"
          >
            Deploy with GitHub &amp; Vercel
          </button>
        </div>
      </footer>

      <VercelGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
