import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import express, { type Request, type Response } from 'express';
import {
  checkLoginRateLimit,
  claimInitialAdminPassword,
  clearLoginFailures,
  clearSessionCookie,
  isAdminSetupRequired,
  isEnvPasswordConfigured,
  isRequestAuthenticated,
  issueSessionCookie,
  recordLoginFailure,
  requireAdmin,
  verifyAdminPassword,
} from './auth.ts';
import {
  type AppRecord,
  appendHistory,
  deleteStoredAsset,
  getStorageBackend,
  isBlobConfigured,
  readApps,
  readHistory,
  resolveLocalFile,
  writeApps,
} from './storage.ts';
import {
  ALLOWED_ICON_EXTS,
  ID_PATTERN,
  LOCAL_KEY_PATTERN,
  MAX_APK_BYTES,
  MAX_ICON_BYTES,
  SLUG_PATTERN,
  cleanText,
  extractLocalKeyFromUrl,
  isValidAssetUrl,
  isValidIconUrl,
  isVercelBlobUrl,
  normalizeSlug,
  safeDecodeHeader,
  sanitizeApkFileName,
  sanitizeDownloadAttachmentName,
} from './validation.ts';

const ICON_CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function sortApps(apps: AppRecord[]): AppRecord[] {
  return [...apps].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

function buildBlobDownloadUrl(blobUrl: string, fileName: string): string {
  try {
    const parsed = new URL(blobUrl);
    parsed.searchParams.set('download', fileName);
    return parsed.toString();
  } catch {
    return blobUrl;
  }
}

export function createApiApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // JSON parser for API endpoints (skip raw binary upload routes).
  app.use((req, res, next) => {
    if (req.path === '/api/admin/upload-file' || req.path === '/api/admin/upload-chunk') {
      next();
      return;
    }
    express.json({ limit: '1mb' })(req, res, next);
  });

  // Security headers for API responses.
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Health & storage mode info
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      storageBackend: getStorageBackend(),
      blobConfigured: isBlobConfigured(),
    });
  });

  // Public app catalog
  app.get('/api/apps', async (req: Request, res: Response) => {
    try {
      let apps = sortApps(await readApps());
      const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const featuredOnly = req.query.featured === 'true';

      if (featuredOnly) {
        apps = apps.filter((item) => item.featured);
      }
      if (query) {
        apps = apps.filter(
          (item) =>
            item.name.toLowerCase().includes(query) ||
            item.slug.toLowerCase().includes(query) ||
            item.shortDescription.toLowerCase().includes(query) ||
            item.description.toLowerCase().includes(query) ||
            item.version.toLowerCase().includes(query)
        );
      }
      res.json(apps);
    } catch {
      res.status(500).json({ error: 'Unable to load applications right now.' });
    }
  });

  // Public individual app detail by slug
  app.get('/api/apps/:slug', async (req: Request, res: Response) => {
    const slug = normalizeSlug(String(req.params.slug || ''));
    if (!slug || !SLUG_PATTERN.test(slug)) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }
    try {
      const apps = await readApps();
      const found = apps.find((item) => item.slug === slug);
      if (!found) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }
      res.json(found);
    } catch {
      res.status(500).json({ error: 'Unable to load application details.' });
    }
  });

  // Increment download counter and return verified download target
  app.post('/api/apps/:slug/download', async (req: Request, res: Response) => {
    const slug = normalizeSlug(String(req.params.slug || ''));
    if (!slug) {
      res.status(400).json({ error: 'Invalid application slug.' });
      return;
    }
    try {
      const apps = await readApps();
      const target = apps.find((item) => item.slug === slug);
      if (!target) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      if (!isBlobConfigured()) {
        const key = extractLocalKeyFromUrl(target.apkUrl, 'apks');
        const localPath = key ? resolveLocalFile('apks', key) : null;
        if (!localPath || !fs.existsSync(localPath)) {
          res.status(404).json({ error: 'The APK file for this application is missing.' });
          return;
        }
      }

      target.downloads += 1;
      await writeApps(apps);

      const attachmentName = sanitizeDownloadAttachmentName(target.slug, target.version, target.apkFileName);
      const downloadUrl = isVercelBlobUrl(target.apkUrl)
        ? buildBlobDownloadUrl(target.apkUrl, attachmentName)
        : `/api/apps/${encodeURIComponent(target.slug)}/file?v=${encodeURIComponent(target.version)}`;

      res.json({
        downloadUrl,
        fileName: attachmentName,
        downloads: target.downloads,
      });
    } catch {
      res.status(500).json({ error: 'Could not prepare the download right now.' });
    }
  });

  // Direct download endpoint (for native browser links & mobile compatibility)
  app.get('/api/apps/:slug/download', async (req: Request, res: Response) => {
    const slug = normalizeSlug(String(req.params.slug || ''));
    if (!slug) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }
    try {
      const apps = await readApps();
      const target = apps.find((item) => item.slug === slug);
      if (!target) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      const attachmentName = sanitizeDownloadAttachmentName(target.slug, target.version, target.apkFileName);

      if (isVercelBlobUrl(target.apkUrl)) {
        target.downloads += 1;
        await writeApps(apps);
        res.redirect(302, buildBlobDownloadUrl(target.apkUrl, attachmentName));
        return;
      }

      const key = extractLocalKeyFromUrl(target.apkUrl, 'apks');
      const localPath = key ? resolveLocalFile('apks', key) : null;
      if (!localPath || !fs.existsSync(localPath)) {
        res.status(404).json({ error: 'APK file is missing from storage.' });
        return;
      }

      target.downloads += 1;
      await writeApps(apps);

      const stat = fs.statSync(localPath);
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${attachmentName}"`);
      res.setHeader('Content-Length', String(stat.size));
      fs.createReadStream(localPath).pipe(res);
    } catch {
      res.status(500).json({ error: 'Download failed.' });
    }
  });

  // Serve APK binary without double-counting after POST /api/apps/:slug/download
  app.get('/api/apps/:slug/file', async (req: Request, res: Response) => {
    const slug = normalizeSlug(String(req.params.slug || ''));
    try {
      const apps = await readApps();
      const target = apps.find((item) => item.slug === slug);
      if (!target) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }
      const attachmentName = sanitizeDownloadAttachmentName(target.slug, target.version, target.apkFileName);

      if (isVercelBlobUrl(target.apkUrl)) {
        res.redirect(302, buildBlobDownloadUrl(target.apkUrl, attachmentName));
        return;
      }

      const key = extractLocalKeyFromUrl(target.apkUrl, 'apks');
      const localPath = key ? resolveLocalFile('apks', key) : null;
      if (!localPath || !fs.existsSync(localPath)) {
        res.status(404).json({ error: 'APK file is missing.' });
        return;
      }

      const stat = fs.statSync(localPath);
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${attachmentName}"`);
      res.setHeader('Content-Length', String(stat.size));
      fs.createReadStream(localPath).pipe(res);
    } catch {
      res.status(500).json({ error: 'Could not read APK file.' });
    }
  });

  // Serve confined local icon & APK assets when running in local-disk preview mode
  app.get('/api/files/icons/:key', (req: Request, res: Response) => {
    const key = String(req.params.key || '');
    if (!LOCAL_KEY_PATTERN.test(key)) {
      res.status(400).json({ error: 'Invalid icon key.' });
      return;
    }
    const ext = path.extname(key).toLowerCase();
    if (!ALLOWED_ICON_EXTS.has(ext)) {
      res.status(400).json({ error: 'Unsupported icon format.' });
      return;
    }
    const localPath = resolveLocalFile('icons', key);
    if (!localPath || !fs.existsSync(localPath)) {
      res.status(404).json({ error: 'Icon not found.' });
      return;
    }
    res.setHeader('Content-Type', ICON_CONTENT_TYPES[ext] || 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    fs.createReadStream(localPath).pipe(res);
  });

  app.get('/api/files/apks/:key', (req: Request, res: Response) => {
    const key = String(req.params.key || '');
    if (!LOCAL_KEY_PATTERN.test(key) || !key.toLowerCase().endsWith('.apk')) {
      res.status(400).json({ error: 'Invalid APK key.' });
      return;
    }
    const localPath = resolveLocalFile('apks', key);
    if (!localPath || !fs.existsSync(localPath)) {
      res.status(404).json({ error: 'APK file not found.' });
      return;
    }
    const stat = fs.statSync(localPath);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(key)}"`);
    res.setHeader('Content-Length', String(stat.size));
    fs.createReadStream(localPath).pipe(res);
  });

  // --- Admin Auth Endpoints ---

  app.get('/api/admin/status', (req: Request, res: Response) => {
    res.json({
      authenticated: isRequestAuthenticated(req),
      setupRequired: isAdminSetupRequired(),
      envPasswordConfigured: isEnvPasswordConfigured(),
      storageBackend: getStorageBackend(),
      blobConfigured: isBlobConfigured(),
    });
  });

  // One-time admin password claim (only active in local preview when ADMIN_PASSWORD is unset)
  app.post('/api/admin/setup', async (req: Request, res: Response) => {
    const customHeader = req.headers['x-requested-with'];
    if (customHeader !== 'BM-Apps') {
      res.status(403).json({ error: 'Invalid request header.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = await claimInitialAdminPassword(password);
    if (!result.ok) {
      res.status(403).json({ error: result.error || 'Setup is not available.' });
      return;
    }
    issueSessionCookie(res);
    res.status(201).json({ ok: true });
  });

  // Rate-limited admin login
  app.post('/api/admin/login', async (req: Request, res: Response) => {
    const limit = checkLoginRateLimit(req);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec || 900));
      res.status(429).json({
        error: `Too many failed attempts. Try again in ${Math.ceil((limit.retryAfterSec || 60) / 60)} minute(s).`,
      });
      return;
    }

    if (isAdminSetupRequired()) {
      res.status(409).json({ error: 'Please create the initial administrator password first.' });
      return;
    }

    if (!isEnvPasswordConfigured() && isBlobConfigured()) {
      res.status(503).json({ error: 'ADMIN_PASSWORD is not configured in Vercel environment variables.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const ok = await verifyAdminPassword(password);
    if (!ok) {
      recordLoginFailure(req);
      res.status(401).json({ error: 'Incorrect administrator password.' });
      return;
    }

    clearLoginFailures(req);
    issueSessionCookie(res);
    res.json({ ok: true });
  });

  app.post('/api/admin/logout', (_req: Request, res: Response) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // --- Protected Admin Data Endpoints ---

  app.get('/api/admin/overview', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const [appsRaw, history] = await Promise.all([readApps(), readHistory()]);
      const apps = sortApps(appsRaw);
      const totalDownloads = apps.reduce((sum, item) => sum + (item.downloads || 0), 0);
      const featuredApps = apps.filter((item) => item.featured).length;
      res.json({
        totalApps: apps.length,
        totalDownloads,
        featuredApps,
        storageBackend: getStorageBackend(),
        apps,
        history,
      });
    } catch {
      res.status(500).json({ error: 'Failed to load dashboard overview.' });
    }
  });

  // Official Vercel Blob client-upload token endpoint (for large APKs & icons)
  app.post('/api/blob/upload', async (req: Request, res: Response) => {
    if (!isBlobConfigured()) {
      res.status(503).json({ error: 'Vercel Blob is not configured on this server.' });
      return;
    }

    const body = req.body as HandleUploadBody;

    // Require admin authentication before issuing any client upload token.
    if (body?.type === 'blob.generate-client-token') {
      if (!isRequestAuthenticated(req)) {
        res.status(401).json({ error: 'Administrator sign-in is required to upload files.' });
        return;
      }
      const customHeader = req.headers['x-requested-with'];
      if (customHeader !== 'BM-Apps') {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
    }

    try {
      const protocol = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
      const webHeaders = new Headers();
      for (const [key, val] of Object.entries(req.headers)) {
        if (typeof val === 'string') webHeaders.set(key, val);
        else if (Array.isArray(val)) webHeaders.set(key, val.join(', '));
      }
      const webRequest = new Request(`${protocol}://${host}${req.originalUrl}`, {
        method: req.method,
        headers: webHeaders,
      });

      const jsonResponse = await handleUpload({
        body,
        request: webRequest,
        onBeforeGenerateToken: async (pathname) => {
          const isIcon = pathname.startsWith('icons/');
          const isApk = pathname.startsWith('apps/');
          if (!isIcon && !isApk) {
            throw new Error('Uploads must target apps/ or icons/.');
          }
          if (pathname.includes('..')) {
            throw new Error('Invalid upload path.');
          }
          return {
            allowedContentTypes: isIcon
              ? ['image/png', 'image/jpeg', 'image/webp']
              : ['application/vnd.android.package-archive', 'application/octet-stream', 'application/zip'],
            maximumSizeInBytes: isIcon ? MAX_ICON_BYTES : MAX_APK_BYTES,
            addRandomSuffix: true,
          };
        },
        onUploadCompleted: async () => {
          // App metadata is saved via the authenticated /api/admin/apps or /replace endpoints.
        },
      });

      res.json(jsonResponse);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload token generation failed.' });
    }
  });

  // Streaming upload endpoint for local-disk persistent mode (AI Studio preview before Blob is linked)
  app.post('/api/admin/upload-file', requireAdmin, (req: Request, res: Response) => {
    const kind = safeDecodeHeader(req.headers['x-upload-kind']);
    const rawFileName = safeDecodeHeader(req.headers['x-file-name']);

    if (kind !== 'apk' && kind !== 'icon') {
      req.resume();
      res.status(400).json({ error: 'Upload kind must be apk or icon.' });
      return;
    }

    const ext = path.extname(rawFileName).toLowerCase();
    if (kind === 'apk' && ext !== '.apk') {
      req.resume();
      res.status(400).json({ error: 'Only .apk files are allowed for application builds.' });
      return;
    }
    if (kind === 'icon' && !ALLOWED_ICON_EXTS.has(ext)) {
      req.resume();
      res.status(400).json({ error: 'App icons must be PNG, JPG, or WebP images.' });
      return;
    }

    const maxBytes = kind === 'apk' ? MAX_APK_BYTES : MAX_ICON_BYTES;
    const declaredLength = Number(req.headers['content-length'] || 0);
    if (declaredLength > maxBytes) {
      req.resume();
      res.status(413).json({
        error: kind === 'apk' ? 'APK file exceeds the 500 MB limit.' : 'Icon image exceeds the 5 MB limit.',
      });
      return;
    }

    const folder = kind === 'apk' ? 'apks' : 'icons';
    const key = `${crypto.randomBytes(8).toString('base64url')}${ext}`;
    const finalPath = resolveLocalFile(folder, key);
    if (!finalPath) {
      req.resume();
      res.status(500).json({ error: 'Could not prepare upload destination.' });
      return;
    }

    fs.mkdirSync(path.dirname(finalPath), { recursive: true });
    const tempPath = `${finalPath}.part`;
    const writeStream = fs.createWriteStream(tempPath, { flags: 'wx' });

    let totalBytes = 0;
    let failed = false;

    const cleanupAndFail = (status: number, message: string) => {
      if (failed) return;
      failed = true;
      writeStream.destroy();
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // Ignore cleanup errors.
      }
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      }
      req.resume();
    };

    req.on('data', (chunk: Buffer) => {
      if (failed) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        cleanupAndFail(
          413,
          kind === 'apk' ? 'APK file exceeds the 500 MB limit.' : 'Icon image exceeds the 5 MB limit.'
        );
        return;
      }
      if (!writeStream.write(chunk)) {
        req.pause();
        writeStream.once('drain', () => req.resume());
      }
    });

    req.on('aborted', () => cleanupAndFail(400, 'Upload was interrupted.'));
    req.on('error', () => cleanupAndFail(500, 'Upload stream failed.'));
    writeStream.on('error', () => cleanupAndFail(500, 'Failed to write file to storage.'));

    req.on('end', () => {
      if (failed) return;
      writeStream.end(() => {
        if (failed) return;
        if (totalBytes === 0) {
          cleanupAndFail(400, 'Uploaded file is empty.');
          return;
        }
        try {
          fs.renameSync(tempPath, finalPath);
        } catch {
          cleanupAndFail(500, 'Could not finalize uploaded file.');
          return;
        }
        res.status(201).json({
          url: `/api/files/${folder}/${key}`,
          fileSize: totalBytes,
          fileName: path.basename(rawFileName).slice(0, 90),
        });
      });
    });
  });

  // --- Chunked upload endpoints (bypasses Cloud Run / proxy single-request body limits) ---
  const MAX_CHUNK_BYTES = 5 * 1024 * 1024; // 5 MB max per chunk
  const UPLOAD_SESSION_PATTERN = /^[A-Za-z0-9_-]{12,32}$/;

  interface PendingChunkUpload {
    id: string;
    kind: 'apk' | 'icon';
    folder: 'apks' | 'icons';
    ext: string;
    fileName: string;
    totalSize: number;
    receivedBytes: number;
    tempPath: string;
    finalKey: string;
    finalPath: string;
    createdAt: number;
  }

  const pendingUploads = new Map<string, PendingChunkUpload>();

  const pruneStaleUploads = () => {
    const cutoff = Date.now() - 60 * 60 * 1000; // 1 hour
    for (const [id, session] of pendingUploads.entries()) {
      if (session.createdAt < cutoff) {
        try {
          if (fs.existsSync(session.tempPath)) fs.unlinkSync(session.tempPath);
        } catch {
          // Ignore cleanup errors.
        }
        pendingUploads.delete(id);
      }
    }
  };

  app.post('/api/admin/upload-init', requireAdmin, (req: Request, res: Response) => {
    pruneStaleUploads();
    const kind = req.body?.kind === 'icon' ? 'icon' : req.body?.kind === 'apk' ? 'apk' : '';
    const rawFileName = typeof req.body?.fileName === 'string' ? req.body.fileName : '';
    const totalSize = Number(req.body?.totalSize);

    if (kind !== 'apk' && kind !== 'icon') {
      res.status(400).json({ error: 'Upload kind must be apk or icon.' });
      return;
    }

    const ext = path.extname(rawFileName).toLowerCase();
    if (kind === 'apk' && ext !== '.apk') {
      res.status(400).json({ error: 'Only .apk files are allowed for application builds.' });
      return;
    }
    if (kind === 'icon' && !ALLOWED_ICON_EXTS.has(ext)) {
      res.status(400).json({ error: 'App icons must be PNG, JPG, or WebP images.' });
      return;
    }

    const maxBytes = kind === 'apk' ? MAX_APK_BYTES : MAX_ICON_BYTES;
    if (!Number.isFinite(totalSize) || totalSize <= 0 || totalSize > maxBytes) {
      res.status(413).json({
        error: kind === 'apk' ? 'APK file must be between 1 byte and 500 MB.' : 'Icon image must be between 1 byte and 5 MB.',
      });
      return;
    }

    const id = crypto.randomBytes(12).toString('base64url');
    const folder = kind === 'apk' ? 'apks' : 'icons';
    const finalKey = `${crypto.randomBytes(8).toString('base64url')}${ext}`;
    const finalPath = resolveLocalFile(folder, finalKey);
    if (!finalPath) {
      res.status(500).json({ error: 'Could not prepare upload destination.' });
      return;
    }

    const tempPath = `${finalPath}.${id}.part`;
    try {
      fs.mkdirSync(path.dirname(finalPath), { recursive: true });
      fs.writeFileSync(tempPath, Buffer.alloc(0), { flag: 'wx' });
    } catch {
      res.status(500).json({ error: 'Could not create temporary upload file.' });
      return;
    }

    pendingUploads.set(id, {
      id,
      kind,
      folder,
      ext,
      fileName: path.basename(rawFileName).slice(0, 90),
      totalSize: Math.round(totalSize),
      receivedBytes: 0,
      tempPath,
      finalKey,
      finalPath,
      createdAt: Date.now(),
    });

    res.status(201).json({ uploadId: id });
  });

  app.post('/api/admin/upload-chunk', requireAdmin, (req: Request, res: Response) => {
    const uploadId = String(req.headers['x-upload-id'] || '');
    const offsetHeader = Number(req.headers['x-chunk-offset']);

    if (!UPLOAD_SESSION_PATTERN.test(uploadId)) {
      req.resume();
      res.status(400).json({ error: 'Invalid upload session ID.' });
      return;
    }

    const session = pendingUploads.get(uploadId);
    if (!session) {
      req.resume();
      res.status(404).json({ error: 'Upload session expired or not found.' });
      return;
    }

    if (!Number.isFinite(offsetHeader) || offsetHeader < 0) {
      req.resume();
      res.status(400).json({ error: 'Invalid chunk offset.' });
      return;
    }

    // Read chunk into memory (strictly bounded at MAX_CHUNK_BYTES = 5 MB).
    const parts: Buffer[] = [];
    let chunkSize = 0;
    let aborted = false;

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      chunkSize += chunk.length;
      if (chunkSize > MAX_CHUNK_BYTES) {
        aborted = true;
        res.status(413).json({ error: 'Upload chunk is too large.' });
        req.resume();
        return;
      }
      parts.push(chunk);
    });

    req.on('error', () => {
      if (aborted) return;
      aborted = true;
      if (!res.headersSent) res.status(500).json({ error: 'Failed while receiving chunk.' });
    });

    req.on('end', () => {
      if (aborted) return;
      const data = Buffer.concat(parts);
      if (data.length === 0) {
        res.status(400).json({ error: 'Empty chunk received.' });
        return;
      }

      // Idempotent retry: if this exact chunk offset was already written, acknowledge cleanly.
      if (offsetHeader + data.length <= session.receivedBytes) {
        res.json({ receivedBytes: session.receivedBytes });
        return;
      }
      if (offsetHeader !== session.receivedBytes) {
        res.status(409).json({
          error: 'Chunk out of order.',
          receivedBytes: session.receivedBytes,
        });
        return;
      }
      if (session.receivedBytes + data.length > session.totalSize) {
        res.status(413).json({ error: 'Uploaded data exceeded declared file size.' });
        return;
      }

      try {
        const fd = fs.openSync(session.tempPath, 'r+');
        try {
          fs.writeSync(fd, data, 0, data.length, offsetHeader);
        } finally {
          fs.closeSync(fd);
        }
        session.receivedBytes += data.length;
        session.createdAt = Date.now();
        res.json({ receivedBytes: session.receivedBytes });
      } catch {
        res.status(500).json({ error: 'Could not save chunk to disk.' });
      }
    });
  });

  app.post('/api/admin/upload-complete', requireAdmin, (req: Request, res: Response) => {
    const uploadId = typeof req.body?.uploadId === 'string' ? req.body.uploadId : '';
    if (!UPLOAD_SESSION_PATTERN.test(uploadId)) {
      res.status(400).json({ error: 'Invalid upload session ID.' });
      return;
    }

    const session = pendingUploads.get(uploadId);
    if (!session) {
      res.status(404).json({ error: 'Upload session not found.' });
      return;
    }

    if (session.receivedBytes !== session.totalSize) {
      res.status(400).json({
        error: `Upload incomplete (${session.receivedBytes} of ${session.totalSize} bytes received).`,
      });
      return;
    }

    try {
      fs.renameSync(session.tempPath, session.finalPath);
      pendingUploads.delete(uploadId);
      res.status(201).json({
        url: `/api/files/${session.folder}/${session.finalKey}`,
        fileSize: session.totalSize,
        fileName: session.fileName,
      });
    } catch {
      res.status(500).json({ error: 'Could not finalize uploaded file.' });
    }
  });

  app.delete('/api/admin/upload-cancel/:uploadId', requireAdmin, (req: Request, res: Response) => {
    const uploadId = String(req.params.uploadId || '');
    if (!UPLOAD_SESSION_PATTERN.test(uploadId)) {
      res.status(400).json({ error: 'Invalid upload session ID.' });
      return;
    }
    const session = pendingUploads.get(uploadId);
    if (session) {
      try {
        if (fs.existsSync(session.tempPath)) fs.unlinkSync(session.tempPath);
      } catch {
        // Ignore cleanup errors.
      }
      pendingUploads.delete(uploadId);
    }
    res.json({ ok: true });
  });

  // Create new app entry
  app.post('/api/admin/apps', requireAdmin, async (req: Request, res: Response) => {
    const body = req.body || {};
    const name = cleanText(body.name, 80);
    const slug = normalizeSlug(cleanText(body.slug || body.name, 64));
    const shortDescription = cleanText(body.shortDescription, 180);
    const description = cleanText(body.description, 4000);
    const version = cleanText(body.version, 32);
    const androidRequirement = cleanText(body.androidRequirement, 64) || 'Android 8.0 or higher';
    const iconUrl = cleanText(body.iconUrl, 500);
    const apkUrl = cleanText(body.apkUrl, 500);
    const apkFileName = sanitizeApkFileName(cleanText(body.apkFileName, 120), slug);
    const fileSize = Number(body.fileSize);
    const featured = Boolean(body.featured);

    if (!name) {
      res.status(400).json({ error: 'Application name is required.' });
      return;
    }
    if (!slug || !SLUG_PATTERN.test(slug)) {
      res.status(400).json({ error: 'Please provide a valid URL slug (letters, numbers, and hyphens).' });
      return;
    }
    if (!shortDescription) {
      res.status(400).json({ error: 'A short description is required.' });
      return;
    }
    if (!version) {
      res.status(400).json({ error: 'Version number is required.' });
      return;
    }
    if (!isValidAssetUrl(apkUrl)) {
      res.status(400).json({ error: 'A valid uploaded APK file URL is required.' });
      return;
    }
    if (!isValidIconUrl(iconUrl)) {
      res.status(400).json({ error: 'App icon URL is invalid.' });
      return;
    }
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_APK_BYTES) {
      res.status(400).json({ error: 'APK file size must be between 1 byte and 500 MB.' });
      return;
    }

    try {
      const apps = await readApps();
      if (apps.some((item) => item.slug === slug)) {
        res.status(409).json({ error: `The URL slug "${slug}" is already in use.` });
        return;
      }

      const now = new Date().toISOString();
      const newApp: AppRecord = {
        id: crypto.randomBytes(6).toString('base64url'),
        name,
        slug,
        shortDescription,
        description: description || shortDescription,
        iconUrl,
        version,
        androidRequirement,
        apkUrl,
        apkFileName,
        fileSize: Math.round(fileSize),
        featured,
        uploadedAt: now,
        updatedAt: now,
        downloads: 0,
      };

      apps.unshift(newApp);
      await writeApps(apps);
      await appendHistory({
        appId: newApp.id,
        appName: newApp.name,
        appSlug: newApp.slug,
        action: 'uploaded',
        version: newApp.version,
        note: `Published v${newApp.version}`,
      });

      res.status(201).json(newApp);
    } catch {
      res.status(500).json({ error: 'Failed to save application metadata.' });
    }
  });

  // Update app details
  app.patch('/api/admin/apps/:id', requireAdmin, async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!ID_PATTERN.test(id)) {
      res.status(400).json({ error: 'Invalid app ID.' });
      return;
    }

    try {
      const apps = await readApps();
      const target = apps.find((item) => item.id === id);
      if (!target) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      const body = req.body || {};
      const nextName = body.name !== undefined ? cleanText(body.name, 80) : target.name;
      const nextSlug = body.slug !== undefined ? normalizeSlug(cleanText(body.slug, 64)) : target.slug;
      const nextShort = body.shortDescription !== undefined ? cleanText(body.shortDescription, 180) : target.shortDescription;
      const nextDesc = body.description !== undefined ? cleanText(body.description, 4000) : target.description;
      const nextVersion = body.version !== undefined ? cleanText(body.version, 32) : target.version;
      const nextAndroid = body.androidRequirement !== undefined ? cleanText(body.androidRequirement, 64) : target.androidRequirement;
      const nextFeatured = body.featured !== undefined ? Boolean(body.featured) : target.featured;
      const nextIconUrl = body.iconUrl !== undefined ? cleanText(body.iconUrl, 500) : target.iconUrl;

      if (!nextName || !nextShort || !nextVersion) {
        res.status(400).json({ error: 'Name, short description, and version are required.' });
        return;
      }
      if (!SLUG_PATTERN.test(nextSlug)) {
        res.status(400).json({ error: 'Invalid URL slug.' });
        return;
      }
      if (nextSlug !== target.slug && apps.some((item) => item.id !== id && item.slug === nextSlug)) {
        res.status(409).json({ error: `The URL slug "${nextSlug}" is already in use.` });
        return;
      }
      if (!isValidIconUrl(nextIconUrl)) {
        res.status(400).json({ error: 'App icon URL is invalid.' });
        return;
      }

      const previousIconUrl = target.iconUrl;
      target.name = nextName;
      target.slug = nextSlug;
      target.shortDescription = nextShort;
      target.description = nextDesc || nextShort;
      target.version = nextVersion;
      target.androidRequirement = nextAndroid || 'Android 8.0 or higher';
      target.featured = nextFeatured;
      target.iconUrl = nextIconUrl;
      target.updatedAt = new Date().toISOString();

      await writeApps(apps);
      if (previousIconUrl && previousIconUrl !== nextIconUrl) {
        await deleteStoredAsset(previousIconUrl, 'icons');
      }

      await appendHistory({
        appId: target.id,
        appName: target.name,
        appSlug: target.slug,
        action: 'updated',
        version: target.version,
        note: `Updated details for v${target.version}`,
      });

      res.json(target);
    } catch {
      res.status(500).json({ error: 'Failed to update application.' });
    }
  });

  // Replace APK with a newer version
  app.post('/api/admin/apps/:id/replace', requireAdmin, async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!ID_PATTERN.test(id)) {
      res.status(400).json({ error: 'Invalid app ID.' });
      return;
    }

    const body = req.body || {};
    const apkUrl = cleanText(body.apkUrl, 500);
    const version = cleanText(body.version, 32);
    const fileSize = Number(body.fileSize);
    const releaseNote = cleanText(body.releaseNote, 240);

    if (!isValidAssetUrl(apkUrl)) {
      res.status(400).json({ error: 'A valid replacement APK file URL is required.' });
      return;
    }
    if (!version) {
      res.status(400).json({ error: 'New version number is required.' });
      return;
    }
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_APK_BYTES) {
      res.status(400).json({ error: 'APK file size must be between 1 byte and 500 MB.' });
      return;
    }

    try {
      const apps = await readApps();
      const target = apps.find((item) => item.id === id);
      if (!target) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      const oldApkUrl = target.apkUrl;
      const oldVersion = target.version;
      target.apkUrl = apkUrl;
      target.apkFileName = sanitizeApkFileName(cleanText(body.apkFileName, 120), target.slug);
      target.version = version;
      target.fileSize = Math.round(fileSize);
      target.updatedAt = new Date().toISOString();

      await writeApps(apps);
      if (oldApkUrl && oldApkUrl !== apkUrl) {
        await deleteStoredAsset(oldApkUrl, 'apks');
      }

      await appendHistory({
        appId: target.id,
        appName: target.name,
        appSlug: target.slug,
        action: 'replaced',
        version: target.version,
        note: releaseNote || `Replaced v${oldVersion} with v${target.version}`,
      });

      res.json(target);
    } catch {
      res.status(500).json({ error: 'Failed to replace APK file.' });
    }
  });

  // Delete application and its stored APK & icon assets
  app.delete('/api/admin/apps/:id', requireAdmin, async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!ID_PATTERN.test(id)) {
      res.status(400).json({ error: 'Invalid app ID.' });
      return;
    }

    try {
      const apps = await readApps();
      const index = apps.findIndex((item) => item.id === id);
      if (index === -1) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      const [removed] = apps.splice(index, 1);
      await writeApps(apps);

      await Promise.all([
        deleteStoredAsset(removed.apkUrl, 'apks'),
        deleteStoredAsset(removed.iconUrl, 'icons'),
      ]);

      await appendHistory({
        appId: removed.id,
        appName: removed.name,
        appSlug: removed.slug,
        action: 'deleted',
        version: removed.version,
        note: `Deleted ${removed.name} (v${removed.version})`,
      });

      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete application.' });
    }
  });

  return app;
}
