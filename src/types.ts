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

export interface AuthStatus {
  authenticated: boolean;
  setupRequired: boolean;
  envPasswordConfigured: boolean;
  storageBackend: StorageBackend;
  blobConfigured: boolean;
}

export interface AdminOverview {
  totalApps: number;
  totalDownloads: number;
  featuredApps: number;
  storageBackend: StorageBackend;
  apps: AppRecord[];
  history: HistoryEvent[];
}
