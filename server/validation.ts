import path from 'node:path';

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ID_PATTERN = /^[A-Za-z0-9_-]{6,32}$/;
export const LOCAL_KEY_PATTERN = /^[A-Za-z0-9_-]{6,40}\.(apk|png|jpg|jpeg|webp)$/i;
export const MAX_APK_BYTES = 500 * 1024 * 1024; // 500 MB (Vercel Blob friendly)
export const MAX_ICON_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_ICON_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\0\r]/g, '').trim().slice(0, maxLen);
}

export function sanitizeApkFileName(raw: string, fallbackSlug: string): string {
  const base = path.basename(String(raw || '')).replace(/[\r\n\t\0]/g, '').trim();
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, '-').replace(/-+/g, '-').slice(0, 90);
  if (cleaned && cleaned.toLowerCase().endsWith('.apk') && cleaned !== '.apk') {
    return cleaned;
  }
  const safeBase = normalizeSlug(fallbackSlug) || 'bm-app';
  return `${safeBase}.apk`;
}

export function sanitizeDownloadAttachmentName(appSlug: string, version: string, fallbackFileName: string): string {
  const slugPart = normalizeSlug(appSlug) || 'app';
  const versionPart = String(version || '')
    .replace(/[^A-Za-z0-9._-]/g, '')
    .slice(0, 24);
  if (slugPart && versionPart) {
    return `${slugPart}-v${versionPart}.apk`;
  }
  return sanitizeApkFileName(fallbackFileName, slugPart);
}

export function isValidAssetUrl(url: string): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/files/') && !trimmed.includes('..')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    // Allow Vercel Blob public store domains (and standard HTTPS asset hosts).
    const host = parsed.hostname.toLowerCase();
    return host.endsWith('.blob.vercel-storage.com') || host.endsWith('.public.blob.vercel-storage.com');
  } catch {
    return false;
  }
}

export function isValidIconUrl(url: string): boolean {
  if (!url) return true; // Optional; defaults to built-in BM emblem on frontend
  if (url.startsWith('/api/files/icons/') && !url.includes('..')) return true;
  return isValidAssetUrl(url);
}

export function safeDecodeHeader(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function extractLocalKeyFromUrl(url: string, folder: 'apks' | 'icons'): string | null {
  const prefix = `/api/files/${folder}/`;
  if (!url || !url.startsWith(prefix)) return null;
  const key = url.slice(prefix.length).split('?')[0];
  return LOCAL_KEY_PATTERN.test(key) ? key : null;
}

export function isVercelBlobUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase().endsWith('.blob.vercel-storage.com')
    );
  } catch {
    return false;
  }
}
