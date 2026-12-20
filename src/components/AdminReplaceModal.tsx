import { useState, type FormEvent } from 'react';
import { Upload, X } from 'lucide-react';
import type { AppRecord, StorageBackend } from '../types';
import { formatBytes, replaceAppApk, uploadAssetFile } from '../lib/api';

interface AdminReplaceModalProps {
  app: AppRecord | null;
  storageBackend: StorageBackend;
  onClose: () => void;
  onReplaced: (updated: AppRecord, message: string) => void;
}

export function AdminReplaceModal({
  app,
  storageBackend,
  onClose,
  onReplaced,
}: AdminReplaceModalProps) {
  const [version, setVersion] = useState('');
  const [releaseNote, setReleaseNote] = useState('');
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [progressText, setProgressText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!app) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!apkFile) {
      setError('Select the new .apk build to upload.');
      return;
    }
    if (!version.trim()) {
      setError('Enter the new version number.');
      return;
    }

    setSubmitting(true);
    setProgress(0);
    setProgressText(`0 KB / ${formatBytes(apkFile.size)}`);
    try {
      const uploaded = await uploadAssetFile(
        apkFile,
        'apk',
        app.slug,
        storageBackend,
        (pct, loadedBytes, totalBytes) => {
          setProgress(pct);
          if (typeof loadedBytes === 'number' && typeof totalBytes === 'number' && totalBytes > 0) {
            setProgressText(`${formatBytes(loadedBytes)} / ${formatBytes(totalBytes)}`);
          }
        }
      );
      const updated = await replaceAppApk(app.id, {
        apkUrl: uploaded.url,
        apkFileName: uploaded.fileName,
        fileSize: uploaded.fileSize,
        version: version.trim(),
        releaseNote: releaseNote.trim(),
      });
      setVersion('');
      setReleaseNote('');
      setApkFile(null);
      onReplaced(updated, `${updated.name} updated to v${updated.version}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not replace APK.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071022]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="replace-apk-title"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-lg rounded-3xl p-6 sm:p-8"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#936D1D] dark:text-[#E7C878]">Replace APK build</p>
            <h2 id="replace-apk-title" className="font-display mt-1 text-2xl font-bold text-[#0D1930] dark:text-white">
              {app.name}
            </h2>
            <p className="mt-1 font-mono text-xs text-[#525E70] tabular-nums dark:text-slate-400">
              Current: v{app.version} · {formatBytes(app.fileSize)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close replace dialog"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#525E70] hover:bg-[#0D1930]/5 dark:text-slate-400 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="replace-version" className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
              New version number *
            </label>
            <input
              id="replace-version"
              type="text"
              value={version}
              onChange={(event) => setVersion(event.target.value)}
              placeholder="e.g. 1.1.0"
              maxLength={32}
              required
              className="h-11 w-full rounded-xl border border-[#0D1930]/15 bg-white px-3.5 font-mono text-sm text-[#0D1930] tabular-nums focus:border-[#936D1D] focus:outline-none dark:border-white/15 dark:bg-[#071022]/70 dark:text-white dark:focus:border-[#D9AF52]"
            />
          </div>

          <div>
            <label htmlFor="replace-note" className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
              Update note (optional)
            </label>
            <input
              id="replace-note"
              type="text"
              value={releaseNote}
              onChange={(event) => setReleaseNote(event.target.value)}
              placeholder="Bug fixes and performance improvements"
              maxLength={240}
              className="h-11 w-full rounded-xl border border-[#0D1930]/15 bg-white px-3.5 text-sm text-[#0D1930] focus:border-[#936D1D] focus:outline-none dark:border-white/15 dark:bg-[#071022]/70 dark:text-white dark:focus:border-[#D9AF52]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
              New APK file *
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#0D1930]/25 bg-[#0D1930]/[0.02] px-5 py-6 text-center hover:border-[#936D1D]/60 dark:border-white/20 dark:bg-white/[0.02] dark:hover:border-[#D9AF52]/60">
              <Upload className="mb-2 h-5 w-5 text-[#936D1D] dark:text-[#E7C878]" aria-hidden="true" />
              <span className="max-w-full truncate text-sm font-medium text-[#0D1930] dark:text-white">
                {apkFile ? apkFile.name : 'Choose new .apk file'}
              </span>
              {apkFile && (
                <span className="mt-1 font-mono text-xs text-[#525E70] tabular-nums dark:text-slate-400">
                  {formatBytes(apkFile.size)}
                </span>
              )}
              <input
                type="file"
                accept=".apk,application/vnd.android.package-archive"
                className="hidden"
                onChange={(event) => {
                  const chosen = event.target.files?.[0] || null;
                  if (chosen && !chosen.name.toLowerCase().endsWith('.apk')) {
                    setError('Please select a valid .apk file.');
                    return;
                  }
                  setError('');
                  setApkFile(chosen);
                }}
              />
            </label>
          </div>

          {submitting && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[#4B5565] dark:text-slate-300">
                <span>Uploading replacement APK{progressText ? ` (${progressText})` : ''}</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#0D1930]/10 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-[#D9AF52] transition-[width] duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl border border-[#0D1930]/15 bg-white px-5 text-sm font-semibold text-[#0D1930] disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="gold-btn inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
            >
              <span>{submitting ? `Uploading ${progress}%` : 'Replace APK'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
