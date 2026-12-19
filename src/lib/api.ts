import type { ApkRecord, HostMode, UploadResponse } from '../types';

const DELETE_TOKENS_KEY = 'dropapk_delete_tokens_v1';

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

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function prettyAppNameFromFile(fileName: string): string {
  const withoutExt = fileName.replace(/\.apk$/i, '');
  const cleaned = withoutExt
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Android App';
}

export function isSafeDownloadUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getShareUrl(id: string): string {
  return `${window.location.origin}/d/${encodeURIComponent(id)}`;
}

export function getDownloadUrl(app: ApkRecord, mode: HostMode): string {
  if (mode === 'static' || app.downloadUrl) {
    const candidate = app.downloadUrl || '';
    return isSafeDownloadUrl(candidate) ? candidate : '#';
  }
  return `/api/download/${encodeURIComponent(app.id)}`;
}

function readTokenMap(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(DELETE_TOKENS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeTokenMap(map: Record<string, string>): void {
  try {
    window.localStorage.setItem(DELETE_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export function getDeleteToken(id: string): string | null {
  return readTokenMap()[id] || null;
}

export function saveDeleteToken(id: string, token: string): void {
  const map = readTokenMap();
  map[id] = token;
  writeTokenMap(map);
}

export function removeDeleteToken(id: string): void {
  const map = readTokenMap();
  delete map[id];
  writeTokenMap(map);
}

async function fetchJsonSafe<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function loadApps(): Promise<{ mode: HostMode; apps: ApkRecord[] }> {
  const health = await fetchJsonSafe<{ ok: boolean; mode?: string }>('/api/health');
  if (health && health.ok) {
    const apps = await fetchJsonSafe<ApkRecord[]>('/api/apps');
    return { mode: 'server', apps: Array.isArray(apps) ? apps : [] };
  }

  // Fallback for static hosting (GitHub + Vercel)
  const staticApps = await fetchJsonSafe<ApkRecord[]>('/apks.json');
  const sanitized = Array.isArray(staticApps)
    ? staticApps.filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.downloadUrl === 'string' &&
          isSafeDownloadUrl(item.downloadUrl)
      )
    : [];
  return { mode: 'static', apps: sanitized };
}

export async function loadSingleApp(id: string, mode: HostMode): Promise<ApkRecord | null> {
  if (mode === 'server') {
    const app = await fetchJsonSafe<ApkRecord>(`/api/apps/${encodeURIComponent(id)}`);
    return app && typeof app.id === 'string' ? app : null;
  }
  const { apps } = await loadApps();
  return apps.find((item) => item.id === id) || null;
}

export function uploadApkFile(
  file: File,
  appName: string,
  onProgress: (percent: number) => void
): Promise<UploadResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.setRequestHeader('X-App-Name', encodeURIComponent(appName));

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      let data: unknown = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && data && typeof data === 'object' && 'app' in data) {
        const result = data as UploadResponse;
        if (result.deleteToken) {
          saveDeleteToken(result.app.id, result.deleteToken);
        }
        resolve(result);
        return;
      }

      const errorMessage =
        data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
          ? (data as { error: string }).error
          : 'Upload failed. Please try again.';
      reject(new Error(errorMessage));
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading. Check your connection and try again.'));
    };

    xhr.send(file);
  });
}

export async function deleteApk(id: string): Promise<void> {
  const token = getDeleteToken(id);
  const response = await fetch(`/api/apps/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: token ? { 'X-Delete-Token': token } : {},
  });

  if (!response.ok) {
    let message = 'Could not delete this APK.';
    try {
      const payload = (await response.json()) as { error?: string };
      if (payload?.error) message = payload.error;
    } catch {
      // Keep default error message.
    }
    throw new Error(message);
  }
  removeDeleteToken(id);
}
