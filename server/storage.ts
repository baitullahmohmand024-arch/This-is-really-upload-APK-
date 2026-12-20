import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { del, list, put } from '@vercel/blob';
import { extractLocalKeyFromUrl, isVercelBlobUrl } from './validation.ts';

export interface AppRecord {
  id: string;
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  iconUrl: string;
  version: string;
  androidRequirement: string;
  apkUrl: string;
  apkFileName: string;
  fileSize: number;
  featured: boolean;
  uploadedAt: string;
  updatedAt: string;
  downloads: number;
}

export interface HistoryEvent {
  id: string;
  appId: string;
  appName: string;
  appSlug: string;
  action: 'uploaded' | 'updated' | 'replaced' | 'deleted';
  version: string;
  note: string;
  timestamp: string;
}

export type StorageBackend = 'vercel-blob' | 'local-disk';

const BLOB_MANIFEST_PATH = 'manifest/bm-apps.json';
const BLOB_HISTORY_PATH = 'manifest/bm-apps-history.json';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const LOCAL_APK_DIR = path.resolve(DATA_DIR, 'uploads');
export const LOCAL_ICON_DIR = path.resolve(DATA_DIR, 'icons');
const LOCAL_MANIFEST_PATH = path.resolve(DATA_DIR, 'manifest.json');
const LOCAL_HISTORY_PATH = path.resolve(DATA_DIR, 'history.json');

const MAX_HISTORY_ITEMS = 120;

export function isBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN && process.env.BLOB_READ_WRITE_TOKEN.trim());
}

export function getStorageBackend(): StorageBackend {
  return isBlobConfigured() ? 'vercel-blob' : 'local-disk';
}

function ensureLocalDirs(): void {
  fs.mkdirSync(LOCAL_APK_DIR, { recursive: true });
  fs.mkdirSync(LOCAL_ICON_DIR, { recursive: true });
  if (!fs.existsSync(LOCAL_MANIFEST_PATH)) {
    fs.writeFileSync(LOCAL_MANIFEST_PATH, '[]', 'utf8');
  }
  if (!fs.existsSync(LOCAL_HISTORY_PATH)) {
    fs.writeFileSync(LOCAL_HISTORY_PATH, '[]', 'utf8');
  }
}

function atomicWriteJson(targetPath: string, data: unknown): void {
  ensureLocalDirs();
  const tmpPath = `${targetPath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

async function readBlobJson<T>(pathname: string, fallback: T): Promise<T> {
  try {
    const result = await list({ prefix: pathname, limit: 5 });
    const match = result.blobs.find((blob) => blob.pathname === pathname);
    if (!match) return fallback;
    const response = await fetch(`${match.url}?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return fallback;
    return (await response.json()) as T;
  } catch {
    return fallback;
  }
}

async function writeBlobJson(pathname: string, data: unknown): Promise<void> {
  await put(pathname, JSON.stringify(data, null, 2), {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 0,
  });
}

export async function readApps(): Promise<AppRecord[]> {
  if (isBlobConfigured()) {
    const listData = await readBlobJson<AppRecord[]>(BLOB_MANIFEST_PATH, []);
    return Array.isArray(listData) ? listData : [];
  }
  ensureLocalDirs();
  try {
    const raw = fs.readFileSync(LOCAL_MANIFEST_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AppRecord[]) : [];
  } catch {
    return [];
  }
}

export async function writeApps(apps: AppRecord[]): Promise<void> {
  if (isBlobConfigured()) {
    await writeBlobJson(BLOB_MANIFEST_PATH, apps);
    return;
  }
  atomicWriteJson(LOCAL_MANIFEST_PATH, apps);
}

export async function readHistory(): Promise<HistoryEvent[]> {
  if (isBlobConfigured()) {
    const items = await readBlobJson<HistoryEvent[]>(BLOB_HISTORY_PATH, []);
    return Array.isArray(items) ? items : [];
  }
  ensureLocalDirs();
  try {
    const raw = fs.readFileSync(LOCAL_HISTORY_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEvent[]) : [];
  } catch {
    return [];
  }
}

export async function appendHistory(event: Omit<HistoryEvent, 'id' | 'timestamp'>): Promise<void> {
  const existing = await readHistory();
  const next: HistoryEvent = {
    ...event,
    id: crypto.randomBytes(6).toString('base64url'),
    timestamp: new Date().toISOString(),
  };
  const updated = [next, ...existing].slice(0, MAX_HISTORY_ITEMS);
  if (isBlobConfigured()) {
    await writeBlobJson(BLOB_HISTORY_PATH, updated);
    return;
  }
  atomicWriteJson(LOCAL_HISTORY_PATH, updated);
}

export function resolveLocalFile(folder: 'apks' | 'icons', key: string): string | null {
  const baseDir = folder === 'apks' ? LOCAL_APK_DIR : LOCAL_ICON_DIR;
  const resolved = path.resolve(baseDir, path.basename(key));
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

export async function deleteStoredAsset(url: string, folder: 'apks' | 'icons'): Promise<void> {
  if (!url) return;
  if (isBlobConfigured() && isVercelBlobUrl(url)) {
    try {
      await del(url);
    } catch {
      // Ignore missing blob errors during cleanup.
    }
    return;
  }
  const key = extractLocalKeyFromUrl(url, folder);
  if (!key) return;
  const localPath = resolveLocalFile(folder, key);
  if (localPath && fs.existsSync(localPath)) {
    try {
      fs.unlinkSync(localPath);
    } catch {
      // Ignore cleanup errors.
    }
  }
}
