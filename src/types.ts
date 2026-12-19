export interface ApkRecord {
  id: string;
  name: string;
  fileName: string;
  size: number;
  uploadedAt: string;
  downloads: number;
  /** Optional direct URL used in static GitHub/Vercel mode (e.g. GitHub Release URL or /downloads/app.apk). */
  downloadUrl?: string;
}

export interface UploadResponse {
  app: ApkRecord;
  deleteToken: string;
}

export type HostMode = 'server' | 'static';
