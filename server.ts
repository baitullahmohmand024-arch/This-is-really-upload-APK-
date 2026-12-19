import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_UPLOAD_BYTES = 200 * 1024 * 1024; // 200 MB
const MAX_STORED_FILES = 50;
const ID_PATTERN = /^[A-Za-z0-9_-]{6,24}$/;

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'apps.json');

interface StoredApkRecord {
  id: string;
  name: string;
  fileName: string;
  size: number;
  uploadedAt: string;
  downloads: number;
  deleteTokenHash: string;
}

interface PublicApkRecord {
  id: string;
  name: string;
  fileName: string;
  size: number;
  uploadedAt: string;
  downloads: number;
}

function ensureStorage(): void {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, '[]', 'utf8');
  }
}

function readRecords(): StoredApkRecord[] {
  ensureStorage();
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRecords(records: StoredApkRecord[]): void {
  ensureStorage();
  const tmpPath = `${STORE_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(records, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function toPublicRecord(record: StoredApkRecord): PublicApkRecord {
  return {
    id: record.id,
    name: record.name,
    fileName: record.fileName,
    size: record.size,
    uploadedAt: record.uploadedAt,
    downloads: record.downloads,
  };
}

function safeDecodeHeader(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function sanitizeFileName(raw: string): string {
  const base = path.basename(raw).replace(/[\r\n\t\0]/g, '').trim();
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, '_').replace(/_+/g, '_');
  const trimmed = cleaned.slice(0, 80);
  if (!trimmed || trimmed === '.apk') return 'app.apk';
  if (trimmed.toLowerCase().endsWith('.apk')) return trimmed;
  return `${trimmed.replace(/\.+$/, '') || 'app'}.apk`;
}

function sanitizeDisplayName(rawName: string, fallbackFileName: string): string {
  const candidate = rawName.replace(/[\r\n\t\0]/g, ' ').replace(/\s+/g, ' ').trim();
  if (candidate) return candidate.slice(0, 80);
  const withoutExt = fallbackFileName.replace(/\.apk$/i, '');
  const readable = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (readable || 'Android App').slice(0, 80);
}

function resolveApkPath(id: string): string | null {
  if (!ID_PATTERN.test(id)) return null;
  const resolved = path.resolve(UPLOAD_DIR, `${id}.apk`);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return null;
  return resolved;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function tokensMatch(provided: string, expectedHash: string): boolean {
  if (!provided || !expectedHash) return false;
  const providedBuf = Buffer.from(hashToken(provided), 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function cleanupFileQuietly(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore cleanup errors for missing/removed temp files.
  }
}

async function createApp() {
  ensureStorage();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Simple health check for host detection
  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, mode: 'server', maxUploadBytes: MAX_UPLOAD_BYTES });
  });

  // List uploaded APKs (newest first)
  app.get('/api/apps', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const records = readRecords()
      .filter((record) => {
        const filePath = resolveApkPath(record.id);
        return Boolean(filePath && fs.existsSync(filePath));
      })
      .sort((a, b) => Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt));
    res.json(records.map(toPublicRecord));
  });

  // Get single APK metadata
  app.get('/api/apps/:id', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '');
    const filePath = resolveApkPath(id);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'This APK link was not found or has been removed.' });
      return;
    }
    const record = readRecords().find((item) => item.id === id);
    if (!record) {
      res.status(404).json({ error: 'This APK link was not found or has been removed.' });
      return;
    }
    res.json(toPublicRecord(record));
  });

  // Stream APK upload directly to disk (avoids memory spikes and supports large APKs)
  app.post('/api/upload', (req: Request, res: Response) => {
    const rawFileName = safeDecodeHeader(req.headers['x-file-name']);
    const rawAppName = safeDecodeHeader(req.headers['x-app-name']);

    if (!rawFileName.trim().toLowerCase().endsWith('.apk')) {
      req.resume();
      res.status(400).json({ error: 'Please select a valid .apk file.' });
      return;
    }

    const declaredLength = Number(req.headers['content-length'] || 0);
    if (declaredLength > MAX_UPLOAD_BYTES) {
      req.resume();
      res.status(413).json({ error: 'APK file is larger than the 200 MB limit.' });
      return;
    }

    const existingRecords = readRecords();
    if (existingRecords.length >= MAX_STORED_FILES) {
      req.resume();
      res.status(507).json({ error: 'Storage is full (50 APK limit). Delete an older APK first.' });
      return;
    }

    const id = crypto.randomBytes(6).toString('base64url');
    const finalPath = resolveApkPath(id);
    if (!finalPath) {
      req.resume();
      res.status(500).json({ error: 'Could not prepare upload path.' });
      return;
    }

    const tempPath = `${finalPath}.part`;
    const safeFileName = sanitizeFileName(rawFileName);
    const displayName = sanitizeDisplayName(rawAppName, safeFileName);
    const writeStream = fs.createWriteStream(tempPath, { flags: 'wx' });

    let totalBytes = 0;
    let finished = false;
    let failed = false;

    const fail = (status: number, message: string) => {
      if (failed || finished) return;
      failed = true;
      writeStream.destroy();
      cleanupFileQuietly(tempPath);
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      }
      req.resume();
    };

    req.on('data', (chunk: Buffer) => {
      if (failed) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_UPLOAD_BYTES) {
        fail(413, 'APK file is larger than the 200 MB limit.');
        return;
      }
      const canContinue = writeStream.write(chunk);
      if (!canContinue) {
        req.pause();
        writeStream.once('drain', () => req.resume());
      }
    });

    req.on('aborted', () => fail(400, 'Upload was interrupted before finishing.'));
    req.on('error', () => fail(500, 'Upload failed while receiving the file.'));
    writeStream.on('error', () => fail(500, 'Could not save the uploaded file.'));

    req.on('end', () => {
      if (failed) return;
      writeStream.end(() => {
        if (failed) return;
        if (totalBytes === 0) {
          fail(400, 'The uploaded file is empty.');
          return;
        }
        try {
          fs.renameSync(tempPath, finalPath);
        } catch {
          fail(500, 'Could not finalize the uploaded APK.');
          return;
        }

        const deleteToken = crypto.randomBytes(24).toString('base64url');
        const newRecord: StoredApkRecord = {
          id,
          name: displayName,
          fileName: safeFileName,
          size: totalBytes,
          uploadedAt: new Date().toISOString(),
          downloads: 0,
          deleteTokenHash: hashToken(deleteToken),
        };

        const records = readRecords();
        records.unshift(newRecord);
        writeRecords(records);

        finished = true;
        res.status(201).json({
          app: toPublicRecord(newRecord),
          deleteToken,
        });
      });
    });
  });

  // Download APK with proper Android package headers
  app.get('/api/download/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const filePath = resolveApkPath(id);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'This APK file was not found.' });
      return;
    }

    const records = readRecords();
    const record = records.find((item) => item.id === id);
    if (!record) {
      res.status(404).json({ error: 'This APK file was not found.' });
      return;
    }

    const stat = fs.statSync(filePath);
    record.downloads += 1;
    writeRecords(records);

    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFileName(record.fileName)}"`);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    const readStream = fs.createReadStream(filePath);
    readStream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).end('Error reading APK file.');
      } else {
        res.end();
      }
    });
    readStream.pipe(res);
  });

  // Delete APK (requires uploader's per-file delete token)
  app.delete('/api/apps/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const filePath = resolveApkPath(id);
    if (!filePath) {
      res.status(400).json({ error: 'Invalid APK ID.' });
      return;
    }

    const providedToken = String(req.headers['x-delete-token'] || '');
    const records = readRecords();
    const index = records.findIndex((item) => item.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'APK not found.' });
      return;
    }

    const target = records[index];
    if (!tokensMatch(providedToken, target.deleteTokenHash)) {
      res.status(403).json({ error: 'Only the browser that uploaded this APK can delete it.' });
      return;
    }

    cleanupFileQuietly(filePath);
    records.splice(index, 1);
    writeRecords(records);
    res.json({ ok: true });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DropAPK running on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
