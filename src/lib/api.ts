import { upload as blobUpload } from '@vercel/blob/client';
import type { AdminOverview, AppRecord, AuthStatus, StorageBackend } from '../types';

const CSRF_HEADER = { 'X-Requested-With': 'BM-Apps' };

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return unit === 0 ? `${Math.round(value)} ${units[unit]}` : `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unit]}`;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function getAppShareUrl(slug: string): string {
  return `${window.location.origin}/apps/${encodeURIComponent(slug)}`;
}

async function parseError(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    if (typeof data?.error === 'string' && data.error.trim()) return data.error;
  } catch {
    // Keep fallback error.
  }
  return fallback;
}

export async function fetchPublicApps(query?: string): Promise<AppRecord[]> {
  const params = query && query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  const response = await fetch(`/api/apps${params}`, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Unable to load applications.'));
  }
  return (await response.json()) as AppRecord[];
}

export async function fetchAppBySlug(slug: string): Promise<AppRecord | null> {
  const response = await fetch(`/api/apps/${encodeURIComponent(slug)}`, { cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(await parseError(response, 'Unable to load application details.'));
  }
  return (await response.json()) as AppRecord;
}

export async function triggerAppDownload(slug: string): Promise<{ downloadUrl: string; fileName: string; downloads: number }> {
  const response = await fetch(`/api/apps/${encodeURIComponent(slug)}/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Download failed. Please try again.'));
  }
  const result = (await response.json()) as { downloadUrl: string; fileName: string; downloads: number };

  // Validate download URL protocol before triggering anchor download.
  const url = result.downloadUrl;
  const safe =
    (url.startsWith('/') && !url.startsWith('//')) ||
    (() => {
      try {
        return new URL(url).protocol === 'https:';
      } catch {
        return false;
      }
    })();

  if (!safe) {
    throw new Error('Download link is invalid.');
  }

  const link = document.createElement('a');
  link.href = url;
  link.download = result.fileName || `${slug}.apk`;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();

  return result;
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  const response = await fetch('/api/admin/status', {
    cache: 'no-store',
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error('Could not verify administrator status.');
  }
  return (await response.json()) as AuthStatus;
}

export async function setupInitialAdmin(password: string): Promise<void> {
  const response = await fetch('/api/admin/setup', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...CSRF_HEADER },
    body: JSON.stringify({ password }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Could not initialize administrator password.'));
  }
}

export async function loginAdmin(password: string): Promise<void> {
  const response = await fetch('/api/admin/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...CSRF_HEADER },
    body: JSON.stringify({ password }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Sign-in failed.'));
  }
}

export async function logoutAdmin(): Promise<void> {
  await fetch('/api/admin/logout', {
    method: 'POST',
    credentials: 'include',
    headers: CSRF_HEADER,
  });
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const response = await fetch('/api/admin/overview', {
    cache: 'no-store',
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Failed to load admin dashboard.'));
  }
  return (await response.json()) as AdminOverview;
}

const CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB chunks (safe for Cloud Run 32MB & proxy limits)
const CHUNK_MAX_RETRIES = 3;

function sendSingleChunk(
  uploadId: string,
  offset: number,
  chunk: Blob,
  onChunkProgress: (loadedInChunk: number) => void
): Promise<number> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/upload-chunk');
    xhr.withCredentials = true;
    xhr.timeout = 60_000;
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-Requested-With', 'BM-Apps');
    xhr.setRequestHeader('X-Upload-Id', uploadId);
    xhr.setRequestHeader('X-Chunk-Offset', String(offset));

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onChunkProgress(event.loaded);
      }
    };

    xhr.onload = () => {
      let data: { receivedBytes?: number; error?: string } | null = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && typeof data?.receivedBytes === 'number') {
        resolve(data.receivedBytes);
        return;
      }
      reject(new Error(data?.error || `Chunk upload failed (HTTP ${xhr.status}).`));
    };

    xhr.onerror = () => reject(new Error('Network error while uploading chunk.'));
    xhr.ontimeout = () => reject(new Error('Chunk upload timed out.'));
    xhr.send(chunk);
  });
}

async function uploadToLocalServer(
  file: File,
  kind: 'apk' | 'icon',
  onProgress: (percent: number, loadedBytes?: number, totalBytes?: number) => void
): Promise<{ url: string; fileSize: number; fileName: string }> {
  const initRes = await fetch('/api/admin/upload-init', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...CSRF_HEADER },
    body: JSON.stringify({
      kind,
      fileName: file.name,
      totalSize: file.size,
    }),
  });

  if (!initRes.ok) {
    throw new Error(await parseError(initRes, 'Could not start upload.'));
  }

  const { uploadId } = (await initRes.json()) as { uploadId: string };
  let offset = 0;

  try {
    while (offset < file.size) {
      const end = Math.min(offset + CHUNK_SIZE_BYTES, file.size);
      const chunk = file.slice(offset, end);

      let chunkUploaded = false;
      let lastError: unknown = null;

      for (let attempt = 1; attempt <= CHUNK_MAX_RETRIES; attempt += 1) {
        try {
          const nextOffset = await sendSingleChunk(uploadId, offset, chunk, (loadedInChunk) => {
            const currentBytes = Math.min(file.size, offset + loadedInChunk);
            const pct = Math.min(99, Math.round((currentBytes / file.size) * 100));
            onProgress(pct, currentBytes, file.size);
          });
          offset = nextOffset;
          onProgress(Math.min(99, Math.round((offset / file.size) * 100)), offset, file.size);
          chunkUploaded = true;
          break;
        } catch (err) {
          lastError = err;
          if (attempt < CHUNK_MAX_RETRIES) {
            await new Promise((r) => window.setTimeout(r, 800 * attempt));
          }
        }
      }

      if (!chunkUploaded) {
        throw lastError instanceof Error ? lastError : new Error('Upload interrupted. Please try again.');
      }
    }

    const completeRes = await fetch('/api/admin/upload-complete', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...CSRF_HEADER },
      body: JSON.stringify({ uploadId }),
    });

    if (!completeRes.ok) {
      throw new Error(await parseError(completeRes, 'Could not finalize uploaded file.'));
    }

    const completed = (await completeRes.json()) as { url: string; fileSize: number; fileName: string };
    onProgress(100, file.size, file.size);
    return completed;
  } catch (err) {
    // Best-effort cleanup of incomplete temp upload.
    fetch(`/api/admin/upload-cancel/${encodeURIComponent(uploadId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: CSRF_HEADER,
    }).catch(() => {});
    throw err;
  }
}

export async function uploadAssetFile(
  file: File,
  kind: 'apk' | 'icon',
  slug: string,
  storageBackend: StorageBackend,
  onProgress: (percent: number, loadedBytes?: number, totalBytes?: number) => void
): Promise<{ url: string; fileSize: number; fileName: string }> {
  const safeSlug = slugify(slug) || 'app';

  if (storageBackend === 'vercel-blob') {
    const extMatch = file.name.toLowerCase().match(/\.[a-z0-9]+$/);
    const ext = extMatch ? extMatch[0] : kind === 'apk' ? '.apk' : '.png';
    const baseName = file.name.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 64) || `file${ext}`;
    const targetPath = kind === 'apk' ? `apps/${safeSlug}/${baseName}` : `icons/${safeSlug}/${baseName}`;

    const blob = await blobUpload(targetPath, file, {
      access: 'public',
      handleUploadUrl: '/api/blob/upload',
      multipart: kind === 'apk' && file.size > 5 * 1024 * 1024,
      headers: CSRF_HEADER,
      onUploadProgress: (event) => {
        if (typeof event.percentage === 'number') {
          onProgress(Math.min(100, Math.round(event.percentage)), event.loaded, event.total);
        }
      },
    });

    onProgress(100, file.size, file.size);
    return {
      url: blob.url,
      fileSize: file.size,
      fileName: file.name,
    };
  }

  return uploadToLocalServer(file, kind, onProgress);
}

export interface CreateAppPayload {
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  version: string;
  androidRequirement: string;
  iconUrl: string;
  apkUrl: string;
  apkFileName: string;
  fileSize: number;
  featured: boolean;
}

export async function createAppRecord(payload: CreateAppPayload): Promise<AppRecord> {
  const response = await fetch('/api/admin/apps', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...CSRF_HEADER },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Failed to create application.'));
  }
  return (await response.json()) as AppRecord;
}

export async function updateAppRecord(
  id: string,
  payload: Partial<Omit<CreateAppPayload, 'apkUrl' | 'apkFileName' | 'fileSize'>>
): Promise<AppRecord> {
  const response = await fetch(`/api/admin/apps/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...CSRF_HEADER },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Failed to update application.'));
  }
  return (await response.json()) as AppRecord;
}

export async function replaceAppApk(
  id: string,
  payload: { apkUrl: string; apkFileName: string; fileSize: number; version: string; releaseNote?: string }
): Promise<AppRecord> {
  const response = await fetch(`/api/admin/apps/${encodeURIComponent(id)}/replace`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...CSRF_HEADER },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Failed to replace APK version.'));
  }
  return (await response.json()) as AppRecord;
}

export async function deleteAppRecord(id: string): Promise<void> {
  const response = await fetch(`/api/admin/apps/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: CSRF_HEADER,
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Failed to delete application.'));
  }
}
