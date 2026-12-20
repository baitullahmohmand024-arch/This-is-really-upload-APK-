import { useState, type FormEvent } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import type { AppRecord, StorageBackend } from '../types';
import {
  createAppRecord,
  formatBytes,
  slugify,
  updateAppRecord,
  uploadAssetFile,
} from '../lib/api';
import { AppIcon } from './AppIcon';

interface AdminAppFormProps {
  mode: 'create' | 'edit';
  initialApp?: AppRecord;
  storageBackend: StorageBackend;
  onSuccess: (app: AppRecord, message: string) => void;
  onCancel?: () => void;
}

export function AdminAppForm({
  mode,
  initialApp,
  storageBackend,
  onSuccess,
  onCancel,
}: AdminAppFormProps) {
  const [name, setName] = useState(initialApp?.name || '');
  const [slug, setSlug] = useState(initialApp?.slug || '');
  const [slugEdited, setSlugEdited] = useState(Boolean(initialApp));
  const [shortDescription, setShortDescription] = useState(initialApp?.shortDescription || '');
  const [description, setDescription] = useState(initialApp?.description || '');
  const [version, setVersion] = useState(initialApp?.version || '1.0.0');
  const [androidRequirement, setAndroidRequirement] = useState(
    initialApp?.androidRequirement || 'Android 8.0 or higher'
  );
  const [featured, setFeatured] = useState(Boolean(initialApp?.featured));

  const [iconFile, setIconFile] = useState<File | null>(null);
  const [iconPreview, setIconPreview] = useState(initialApp?.iconUrl || '');
  const [apkFile, setApkFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugEdited) {
      setSlug(slugify(value));
    }
  };

  const handlePickIcon = (file: File | null) => {
    setError('');
    if (!file) return;
    if (!/\.(png|jpe?g|webp)$/i.test(file.name)) {
      setError('App icon must be a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('App icon must be 5 MB or smaller.');
      return;
    }
    setIconFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setIconPreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handlePickApk = (file: File | null) => {
    setError('');
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      setError('Please select a valid Android .apk file.');
      return;
    }
    if (file.size === 0) {
      setError('The selected APK file is empty.');
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setError('APK file must be 500 MB or smaller.');
      return;
    }
    setApkFile(file);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    const cleanName = name.trim();
    const cleanSlug = slugify(slug || cleanName);
    const cleanShort = shortDescription.trim();
    const cleanVersion = version.trim();

    if (!cleanName) {
      setError('Application name is required.');
      return;
    }
    if (!cleanSlug) {
      setError('A valid URL slug is required.');
      return;
    }
    if (!cleanShort) {
      setError('Please add a short description.');
      return;
    }
    if (!cleanVersion) {
      setError('Please enter a version number (for example 1.0.0).');
      return;
    }
    if (mode === 'create' && !apkFile) {
      setError('Please select an Android .apk file to upload.');
      return;
    }

    setSubmitting(true);
    setUploadProgress(0);

    try {
      let finalIconUrl = initialApp?.iconUrl || '';
      if (iconFile) {
        setStatusLabel('Uploading app icon...');
        const uploadedIcon = await uploadAssetFile(
          iconFile,
          'icon',
          cleanSlug,
          storageBackend,
          (pct) => setUploadProgress(Math.round(pct * 0.25))
        );
        finalIconUrl = uploadedIcon.url;
      }

      if (mode === 'create') {
        setStatusLabel(`Uploading APK (0 KB / ${formatBytes(apkFile!.size)})...`);
        const uploadedApk = await uploadAssetFile(
          apkFile!,
          'apk',
          cleanSlug,
          storageBackend,
          (pct, loadedBytes, totalBytes) => {
            setUploadProgress(iconFile ? 25 + Math.round(pct * 0.7) : Math.round(pct * 0.95));
            if (typeof loadedBytes === 'number' && typeof totalBytes === 'number' && totalBytes > 0) {
              setStatusLabel(`Uploading APK (${formatBytes(loadedBytes)} / ${formatBytes(totalBytes)})...`);
            }
          }
        );

        setStatusLabel('Saving application record...');
        const created = await createAppRecord({
          name: cleanName,
          slug: cleanSlug,
          shortDescription: cleanShort,
          description: description.trim() || cleanShort,
          version: cleanVersion,
          androidRequirement: androidRequirement.trim() || 'Android 8.0 or higher',
          iconUrl: finalIconUrl,
          apkUrl: uploadedApk.url,
          apkFileName: uploadedApk.fileName,
          fileSize: uploadedApk.fileSize,
          featured,
        });
        setUploadProgress(100);
        onSuccess(created, `${created.name} (v${created.version}) published successfully.`);
      } else if (initialApp) {
        setStatusLabel('Saving changes...');
        const updated = await updateAppRecord(initialApp.id, {
          name: cleanName,
          slug: cleanSlug,
          shortDescription: cleanShort,
          description: description.trim() || cleanShort,
          version: cleanVersion,
          androidRequirement: androidRequirement.trim() || 'Android 8.0 or higher',
          iconUrl: finalIconUrl,
          featured,
        });
        setUploadProgress(100);
        onSuccess(updated, `${updated.name} updated successfully.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
      setStatusLabel('');
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="app-name" className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
            Application name *
          </label>
          <input
            id="app-name"
            type="text"
            value={name}
            onChange={(event) => handleNameChange(event.target.value)}
            placeholder="TailorMate"
            maxLength={80}
            required
            className="h-11 w-full rounded-xl border border-[#0D1930]/15 bg-white px-3.5 text-sm text-[#0D1930] focus:border-[#936D1D] focus:outline-none dark:border-white/15 dark:bg-[#071022]/70 dark:text-white dark:focus:border-[#D9AF52]"
          />
        </div>

        <div>
          <label htmlFor="app-slug" className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
            Unique URL slug *
          </label>
          <div className="flex h-11 items-center overflow-hidden rounded-xl border border-[#0D1930]/15 bg-white focus-within:border-[#936D1D] dark:border-white/15 dark:bg-[#071022]/70 dark:focus-within:border-[#D9AF52]">
            <span className="border-r border-[#0D1930]/10 px-3 font-mono text-xs text-[#525E70] dark:border-white/10 dark:text-slate-400">
              /apps/
            </span>
            <input
              id="app-slug"
              type="text"
              value={slug}
              onChange={(event) => {
                setSlugEdited(true);
                setSlug(slugify(event.target.value));
              }}
              placeholder="tailormate"
              maxLength={64}
              required
              className="h-full w-full bg-transparent px-3 font-mono text-sm text-[#0D1930] focus:outline-none dark:text-white"
            />
          </div>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="app-version" className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
            Version number *
          </label>
          <input
            id="app-version"
            type="text"
            value={version}
            onChange={(event) => setVersion(event.target.value)}
            placeholder="1.0.0"
            maxLength={32}
            required
            className="h-11 w-full rounded-xl border border-[#0D1930]/15 bg-white px-3.5 font-mono text-sm text-[#0D1930] tabular-nums focus:border-[#936D1D] focus:outline-none dark:border-white/15 dark:bg-[#071022]/70 dark:text-white dark:focus:border-[#D9AF52]"
          />
        </div>

        <div>
          <label htmlFor="app-android" className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
            Android requirement *
          </label>
          <input
            id="app-android"
            type="text"
            value={androidRequirement}
            onChange={(event) => setAndroidRequirement(event.target.value)}
            placeholder="Android 8.0 or higher"
            maxLength={64}
            required
            className="h-11 w-full rounded-xl border border-[#0D1930]/15 bg-white px-3.5 text-sm text-[#0D1930] focus:border-[#936D1D] focus:outline-none dark:border-white/15 dark:bg-[#071022]/70 dark:text-white dark:focus:border-[#D9AF52]"
          />
        </div>
      </div>

      <div>
        <label htmlFor="app-short" className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
          Short description *
        </label>
        <input
          id="app-short"
          type="text"
          value={shortDescription}
          onChange={(event) => setShortDescription(event.target.value)}
          placeholder="One concise sentence shown on app cards and share previews."
          maxLength={180}
          required
          className="h-11 w-full rounded-xl border border-[#0D1930]/15 bg-white px-3.5 text-sm text-[#0D1930] focus:border-[#936D1D] focus:outline-none dark:border-white/15 dark:bg-[#071022]/70 dark:text-white dark:focus:border-[#D9AF52]"
        />
      </div>

      <div>
        <label htmlFor="app-full" className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
          Full description
        </label>
        <textarea
          id="app-full"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={4}
          maxLength={4000}
          placeholder="Explain features, what is included in this release, and any setup tips for users."
          className="w-full rounded-xl border border-[#0D1930]/15 bg-white px-3.5 py-3 text-sm leading-relaxed text-[#0D1930] focus:border-[#936D1D] focus:outline-none dark:border-white/15 dark:bg-[#071022]/70 dark:text-white dark:focus:border-[#D9AF52]"
        />
      </div>

      {/* App Icon upload */}
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#0D1930]/10 bg-[#0D1930]/[0.02] p-4 dark:border-white/10 dark:bg-white/[0.03]">
        <AppIcon src={iconPreview} alt="App icon preview" size="md" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-[#0D1930] dark:text-white">App icon (optional)</p>
          <p className="text-xs text-[#525E70] dark:text-slate-400">
            Square PNG, JPG, or WebP up to 5 MB. Defaults to the BM Apps emblem if skipped.
          </p>
        </div>
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#0D1930]/15 bg-white px-4 text-xs font-semibold text-[#0D1930] transition-colors hover:border-[#936D1D]/50 dark:border-white/15 dark:bg-[#0D1930] dark:text-white dark:hover:border-[#D9AF52]/50 whitespace-nowrap shrink-0">
          <ImagePlus className="h-4 w-4" aria-hidden="true" />
          <span>{iconFile ? 'Change icon' : 'Choose icon'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(event) => handlePickIcon(event.target.files?.[0] || null)}
          />
        </label>
      </div>

      {/* APK file upload (only required on create) */}
      {mode === 'create' && (
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#4B5565] dark:text-slate-300">
            Android APK file *
          </label>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#0D1930]/25 bg-[#0D1930]/[0.02] px-6 py-8 text-center transition-colors hover:border-[#936D1D]/60 dark:border-white/20 dark:bg-white/[0.02] dark:hover:border-[#D9AF52]/60">
            <Upload className="mb-3 h-6 w-6 text-[#936D1D] dark:text-[#E7C878]" aria-hidden="true" />
            {apkFile ? (
              <>
                <span className="font-display max-w-full truncate text-base font-semibold text-[#0D1930] dark:text-white">
                  {apkFile.name}
                </span>
                <span className="mt-1 font-mono text-xs text-[#525E70] tabular-nums dark:text-slate-400">
                  {formatBytes(apkFile.size)} · Click to choose another file
                </span>
              </>
            ) : (
              <>
                <span className="font-display text-base font-semibold text-[#0D1930] dark:text-white">
                  Select your .apk file
                </span>
                <span className="mt-1 text-xs text-[#525E70] dark:text-slate-400">
                  Supports Android APK packages up to 500 MB
                </span>
              </>
            )}
            <input
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              className="hidden"
              onChange={(event) => handlePickApk(event.target.files?.[0] || null)}
            />
          </label>
        </div>
      )}

      {/* Featured checkbox */}
      <label className="flex cursor-pointer items-center gap-3 text-sm text-[#0D1930] dark:text-slate-200">
        <input
          type="checkbox"
          checked={featured}
          onChange={(event) => setFeatured(event.target.checked)}
          className="h-4 w-4 accent-[#D9AF52]"
        />
        <span>Feature this application at the top of the BM Apps homepage</span>
      </label>

      {/* Real upload progress */}
      {submitting && (
        <div className="space-y-2 rounded-xl border border-[#0D1930]/10 bg-[#0D1930]/[0.02] p-4 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center justify-between text-xs text-[#4B5565] dark:text-slate-300">
            <span>{statusLabel || 'Working...'}</span>
            <span className="font-mono tabular-nums">{uploadProgress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#0D1930]/10 dark:bg-white/10">
            <div
              className="h-full rounded-full bg-[#D9AF52] transition-[width] duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#0D1930]/10 pt-5 dark:border-white/10">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl border border-[#0D1930]/15 bg-white px-5 text-sm font-semibold text-[#0D1930] transition-colors hover:bg-[#0D1930]/5 disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="gold-btn inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {submitting
              ? `${uploadProgress}%`
              : mode === 'create'
                ? 'Upload & Publish App'
                : 'Save Changes'}
          </span>
        </button>
      </div>
    </form>
  );
}
