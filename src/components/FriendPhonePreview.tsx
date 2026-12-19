import { Download, Smartphone } from 'lucide-react';
import { formatBytes } from '../lib/api';

interface FriendPhonePreviewProps {
  appName: string;
  fileName: string;
  size: number | null;
  ready: boolean;
  onOpenDownload?: () => void;
}

export function FriendPhonePreview({
  appName,
  fileName,
  size,
  ready,
  onOpenDownload,
}: FriendPhonePreviewProps) {
  const displayName = appName.trim() || 'Your Android App';
  const displayMeta = size ? `${formatBytes(size)} · .apk` : 'Direct .apk file';

  return (
    <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-[#E4E7EC] bg-white p-8 lg:p-10">
      <div className="mb-5 flex w-full max-w-[290px] items-center justify-between text-xs text-[#525B6C]">
        <span>What your friend sees</span>
        <span className="font-mono tabular-nums">Android</span>
      </div>

      <div className="relative w-full max-w-[290px] rounded-[2.25rem] border border-[#D8DCE3] bg-[#F7F8FA] p-3">
        {/* Top speaker notch */}
        <div className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-[#D1D5DB]" />

        {/* Screen */}
        <div className="flex min-h-[372px] flex-col justify-between rounded-[1.5rem] border border-[#E4E7EC] bg-white p-6">
          <div className="flex items-center justify-between text-xs text-[#525B6C]">
            <span className="font-display font-semibold text-[#111827]">DropAPK</span>
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
          </div>

          <div className="my-6 flex flex-col items-center text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0F7A52]/10 text-[#0F7A52]">
              <svg
                viewBox="0 0 24 24"
                className="h-8 w-8"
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

            <h3 className="font-display line-clamp-2 text-xl font-semibold tracking-tight text-[#111827]">
              {displayName}
            </h3>
            <p className="mt-1.5 font-mono text-xs text-[#525B6C] tabular-nums">{displayMeta}</p>
            <p className="mt-1 max-w-full truncate text-xs text-[#525B6C]">{fileName || 'Ready to share'}</p>
          </div>

          <div>
            {ready && onOpenDownload ? (
              <button
                type="button"
                onClick={onOpenDownload}
                className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0F7A52] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B6141] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F7A52]"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Download APK</span>
              </button>
            ) : (
              <div className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F7A52] px-4 text-sm font-semibold text-white opacity-90">
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Download APK</span>
              </div>
            )}
            <p className="mt-3 text-center text-[11px] text-[#525B6C]">
              One tap to download on Android
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
