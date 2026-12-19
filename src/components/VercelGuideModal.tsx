import { useMemo, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { isSafeDownloadUrl } from '../lib/api';

interface VercelGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function VercelGuideModal({ open, onClose }: VercelGuideModalProps) {
  const [name, setName] = useState('My App');
  const [url, setUrl] = useState('');
  const [sizeMb, setSizeMb] = useState('');
  const [copied, setCopied] = useState(false);

  const generatedJson = useMemo(() => {
    const cleanName = name.trim() || 'My App';
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'my-app';
    const cleanUrl = url.trim() || 'https://github.com/YOUR_NAME/YOUR_REPO/releases/download/v1.0/app.apk';
    const parsedMb = Number.parseFloat(sizeMb);
    const bytes = Number.isFinite(parsedMb) && parsedMb > 0 ? Math.round(parsedMb * 1024 * 1024) : 0;
    const fileName = cleanUrl.split('/').pop()?.split('?')[0] || `${slug}.apk`;

    return JSON.stringify(
      [
        {
          id: slug,
          name: cleanName,
          fileName: fileName.endsWith('.apk') ? fileName : `${slug}.apk`,
          size: bytes,
          uploadedAt: new Date().toISOString(),
          downloads: 0,
          downloadUrl: cleanUrl,
        },
      ],
      null,
      2
    );
  }, [name, url, sizeMb]);

  if (!open) return null;

  const urlInvalid = Boolean(url.trim()) && !isSafeDownloadUrl(url.trim());

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(generatedJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable.
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vercel-guide-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E4E7EC] bg-white p-6 sm:p-8"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="vercel-guide-title" className="font-display text-2xl font-semibold tracking-tight text-[#111827]">
              Hosting on GitHub &amp; Vercel
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#525B6C]">
              Vercel static hosting doesn’t save browser uploads directly. Put your APK in GitHub Releases (supports large files for free) and link it here.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#525B6C] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <ol className="mt-6 space-y-3 border-t border-[#E4E7EC] pt-6 text-sm leading-relaxed text-[#111827]">
          <li>
            <span className="font-semibold">1. Upload APK to GitHub Releases.</span>{' '}
            <span className="text-[#525B6C]">Open your repo → Releases → Create a new release → attach your .apk file and publish.</span>
          </li>
          <li>
            <span className="font-semibold">2. Copy the direct .apk link.</span>{' '}
            <span className="text-[#525B6C]">Right-click your uploaded APK under Assets and copy its link.</span>
          </li>
          <li>
            <span className="font-semibold">3. Paste into public/apks.json.</span>{' '}
            <span className="text-[#525B6C]">Generate it below, save to your repo, and push to GitHub. Vercel updates automatically.</span>
          </li>
        </ol>

        <div className="mt-6 space-y-3 border-t border-[#E4E7EC] pt-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="gh-app-name" className="mb-1.5 block text-xs font-medium text-[#525B6C]">
                App name
              </label>
              <input
                id="gh-app-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="My App"
                className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#111827] focus:border-[#0F7A52] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="gh-app-size" className="mb-1.5 block text-xs font-medium text-[#525B6C]">
                Size (MB)
              </label>
              <input
                id="gh-app-size"
                type="number"
                min="0"
                step="0.1"
                value={sizeMb}
                onChange={(event) => setSizeMb(event.target.value)}
                placeholder="18.5"
                className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-sm text-[#111827] tabular-nums focus:border-[#0F7A52] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="gh-apk-url" className="mb-1.5 block text-xs font-medium text-[#525B6C]">
              GitHub Release .apk link (or /downloads/app.apk)
            </label>
            <input
              id="gh-apk-url"
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://github.com/you/repo/releases/download/v1/app.apk"
              className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 font-mono text-xs text-[#111827] focus:border-[#0F7A52] focus:outline-none"
            />
            {urlInvalid && (
              <p className="mt-1 text-xs text-[#DC2626]">
                Use an https:// URL or a relative /downloads/... path.
              </p>
            )}
          </div>

          <div className="relative">
            <pre className="max-h-48 overflow-x-auto rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] p-4 font-mono text-xs leading-relaxed text-[#111827]">
              {generatedJson}
            </pre>
            <button
              type="button"
              onClick={handleCopyJson}
              disabled={urlInvalid}
              className="absolute top-3 right-3 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#0F7A52]" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{copied ? 'Copied' : 'Copy JSON'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
