import 'dotenv/config';
import express, { type RequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import QRCode from 'qrcode';
import { db, storageRoot, incomingRoot, audit } from './db.js';
import { issueToken, requireAuth, type AuthRequest } from './auth.js';

const app = express();
const port = Number(process.env.PORT ?? 4000);
const maxUpload = Number(process.env.MAX_UPLOAD_BYTES ?? 10 * 1024 * 1024 * 1024);
const defaultQuotaBytes = Number(process.env.DEFAULT_QUOTA_BYTES ?? 10 * 1024 * 1024 * 1024);
const allowedOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: allowedOrigin, credentials: false }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false }));

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, incomingRoot),
    filename: (_req, _file, cb) => cb(null, crypto.randomUUID())
  }),
  limits: { fileSize: maxUpload, files: 1 }
});
const handleUpload: RequestHandler = (req, res, next) => upload.single('file')(req, res, (error) => {
  if (error) return res.status(error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: error.message });
  next();
});
const credentials = z.object({ email: z.string().email().max(254), password: z.string().min(12).max(128), name: z.string().trim().min(1).max(80).optional() });
const idPattern = /^[0-9a-f-]{36}$/i;
const fileRow = db.prepare('SELECT id, name, mime_type AS mimeType, size_bytes AS size, favorite, tags, created_at AS createdAt FROM files WHERE id = ? AND owner_id = ? AND deleted_at IS NULL');

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'vesper', time: new Date().toISOString() }));
app.get('/api/setup/status', (_req, res) => res.json({ initialized: Boolean(db.prepare('SELECT 1 FROM users LIMIT 1').get()) }));
app.post('/api/setup', async (req, res) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid setup details.' });
  if (db.prepare('SELECT 1 FROM users LIMIT 1').get()) return res.status(409).json({ error: 'Setup has already been completed.' });
  const id = crypto.randomUUID();
  const { email, password, name } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 12);
  db.prepare('INSERT INTO users(id,email,name,password_hash,role,quota_bytes) VALUES(?,?,?,?,?,?)').run(id, email.toLowerCase(), name ?? 'Vesper Owner', passwordHash, 'owner', defaultQuotaBytes);
  audit(id, 'instance.setup');
  return res.status(201).json({ token: issueToken({ id, role: 'owner' }), user: { id, email: email.toLowerCase(), name: name ?? 'Vesper Owner', role: 'owner' } });
});
app.post('/api/auth/login', async (req, res) => {
  const parsed = credentials.omit({ name: true }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Email or password is invalid.' });
  const user = db.prepare('SELECT id,email,name,password_hash AS passwordHash,role FROM users WHERE email = ?').get(parsed.data.email.toLowerCase()) as { id: string; email: string; name: string; passwordHash: string; role: string } | undefined;
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return res.status(401).json({ error: 'Email or password is invalid.' });
  audit(user.id, 'auth.login');
  return res.json({ token: issueToken(user), user: { id: user.id, email: user.email, name: user.name, role: user.role } });
});

app.get('/api/me', requireAuth, (req: AuthRequest, res) => {
  const user = db.prepare('SELECT id,email,name,role,quota_bytes AS quotaBytes FROM users WHERE id=?').get(req.user!.id);
  return user ? res.json(user) : res.status(404).json({ error: 'Account not found.' });
});
app.get('/api/files', requireAuth, (req: AuthRequest, res) => {
  const search = String(req.query.q ?? '').trim().slice(0, 200);
  const starred = req.query.starred === 'true';
  const query = `SELECT id,name,mime_type AS mimeType,size_bytes AS size,favorite,tags,created_at AS createdAt
    FROM files WHERE owner_id=? AND deleted_at IS NULL ${starred ? 'AND favorite=1' : ''} AND name LIKE ? ORDER BY created_at DESC LIMIT 500`;
  const files = db.prepare(query).all(req.user!.id, `%${search.replace(/[\\%_]/g, '\\$&')}%`);
  return res.json({ files });
});
app.post('/api/files', requireAuth, handleUpload, (req: AuthRequest, res) => {
  const incoming = req.file;
  if (!incoming) return res.status(400).json({ error: 'Choose a file to upload.' });
  if (req.user!.role === 'viewer') { fs.rmSync(incoming.path, { force: true }); return res.status(403).json({ error: 'Viewers cannot upload files.' }); }
  const usage = db.prepare('SELECT COALESCE(SUM(size_bytes),0) AS usedBytes FROM files WHERE owner_id=? AND deleted_at IS NULL').get(req.user!.id) as { usedBytes: number };
  const quota = db.prepare('SELECT quota_bytes AS quotaBytes FROM users WHERE id=?').get(req.user!.id) as { quotaBytes: number } | undefined;
  if (quota?.quotaBytes && usage.usedBytes + incoming.size > quota.quotaBytes) {
    fs.rmSync(incoming.path, { force: true });
    return res.status(413).json({ error: 'This upload would exceed your storage quota.' });
  }
  const id = crypto.randomUUID();
  const storageKey = `${crypto.randomUUID()}${path.extname(path.basename(incoming.originalname)).slice(0, 20)}`;
  const safeName = path.basename(incoming.originalname).replace(/[\\/\0-\x1f]/g, '_').slice(0, 255) || 'unnamed-file';
  const target = path.join(storageRoot, storageKey);
  try {
    fs.renameSync(incoming.path, target);
    db.prepare('INSERT INTO files(id,owner_id,name,mime_type,size_bytes,storage_key) VALUES(?,?,?,?,?,?)')
      .run(id, req.user!.id, safeName, incoming.mimetype || 'application/octet-stream', incoming.size, storageKey);
  } catch {
    fs.rmSync(incoming.path, { force: true });
    fs.rmSync(target, { force: true });
    return res.status(500).json({ error: 'Upload could not be saved.' });
  }
  audit(req.user!.id, 'file.upload', id, { name: safeName, size: incoming.size });
  return res.status(201).json({ file: fileRow.get(id, req.user!.id) });
});
app.get('/api/files/:id/download', requireAuth, (req: AuthRequest, res) => {
  if (!idPattern.test(req.params.id!)) return res.status(400).json({ error: 'Invalid file identifier.' });
  const row = db.prepare('SELECT name,mime_type AS mimeType,storage_key AS storageKey FROM files WHERE id=? AND owner_id=? AND deleted_at IS NULL').get(req.params.id!, req.user!.id) as { name: string; mimeType: string; storageKey: string } | undefined;
  if (!row) return res.status(404).json({ error: 'File not found.' });
  audit(req.user!.id, 'file.download', req.params.id!);
  res.setHeader('Content-Type', row.mimeType);
  res.download(path.join(storageRoot, row.storageKey), row.name);
});
app.patch('/api/files/:id/favorite', requireAuth, (req: AuthRequest, res) => {
  if (!idPattern.test(req.params.id!)) return res.status(400).json({ error: 'Invalid file identifier.' });
  const result = db.prepare('UPDATE files SET favorite=CASE favorite WHEN 1 THEN 0 ELSE 1 END WHERE id=? AND owner_id=? AND deleted_at IS NULL').run(req.params.id!, req.user!.id);
  if (!result.changes) return res.status(404).json({ error: 'File not found.' });
  audit(req.user!.id, 'file.favorite', req.params.id!);
  return res.json({ file: fileRow.get(req.params.id!, req.user!.id) });
});
app.delete('/api/files/:id', requireAuth, (req: AuthRequest, res) => {
  if (!idPattern.test(req.params.id!)) return res.status(400).json({ error: 'Invalid file identifier.' });
  if (req.user!.role === 'viewer') return res.status(403).json({ error: 'Viewers cannot delete files.' });
  const result = db.prepare('UPDATE files SET deleted_at=CURRENT_TIMESTAMP WHERE id=? AND owner_id=? AND deleted_at IS NULL').run(req.params.id!, req.user!.id);
  if (!result.changes) return res.status(404).json({ error: 'File not found.' });
  audit(req.user!.id, 'file.trash', req.params.id!);
  return res.status(204).end();
});
app.get('/api/trash', requireAuth, (req: AuthRequest, res) => {
  const files = db.prepare('SELECT id,name,mime_type AS mimeType,size_bytes AS size,deleted_at AS deletedAt FROM files WHERE owner_id=? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC').all(req.user!.id);
  return res.json({ files });
});
app.post('/api/trash/:id/restore', requireAuth, (req: AuthRequest, res) => {
  if (!idPattern.test(req.params.id!)) return res.status(400).json({ error: 'Invalid file identifier.' });
  const result = db.prepare('UPDATE files SET deleted_at=NULL WHERE id=? AND owner_id=? AND deleted_at IS NOT NULL').run(req.params.id!, req.user!.id);
  if (!result.changes) return res.status(404).json({ error: 'File not found in trash.' });
  audit(req.user!.id, 'file.restore', req.params.id!);
  return res.json({ restored: true });
});
app.delete('/api/trash/:id', requireAuth, (req: AuthRequest, res) => {
  if (!idPattern.test(req.params.id!)) return res.status(400).json({ error: 'Invalid file identifier.' });
  const row = db.prepare('SELECT storage_key AS storageKey FROM files WHERE id=? AND owner_id=? AND deleted_at IS NOT NULL').get(req.params.id!, req.user!.id) as { storageKey: string } | undefined;
  if (!row) return res.status(404).json({ error: 'File not found in trash.' });
  const deleted = db.prepare('DELETE FROM files WHERE id=? AND owner_id=? AND deleted_at IS NOT NULL').run(req.params.id!, req.user!.id);
  if (!deleted.changes) return res.status(404).json({ error: 'File not found in trash.' });
  fs.rmSync(path.join(storageRoot, row.storageKey), { force: true });
  audit(req.user!.id, 'file.delete.permanent', req.params.id!);
  return res.status(204).end();
});
app.post('/api/files/:id/shares', requireAuth, async (req: AuthRequest, res) => {
  if (!idPattern.test(req.params.id!)) return res.status(400).json({ error: 'Invalid file identifier.' });
  const input = z.object({ password: z.string().min(8).max(128).optional(), expiresAt: z.string().datetime().optional(), maxDownloads: z.number().int().min(1).max(100000).optional() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Invalid share settings.' });
  const file = db.prepare('SELECT id FROM files WHERE id=? AND owner_id=? AND deleted_at IS NULL').get(req.params.id!, req.user!.id);
  if (!file) return res.status(404).json({ error: 'File not found.' });
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(24).toString('base64url');
  const passwordHash = input.data.password ? await bcrypt.hash(input.data.password, 10) : null;
  db.prepare('INSERT INTO shares(id,file_id,owner_id,token,password_hash,expires_at,max_downloads) VALUES(?,?,?,?,?,?,?)')
    .run(id, req.params.id!, req.user!.id, token, passwordHash, input.data.expiresAt ?? null, input.data.maxDownloads ?? null);
  const lanAddress = ipv4Addresses()[0];
  const lanUrl = lanAddress ? `http://${lanAddress}:${port}/api/share/${token}` : `http://localhost:${port}/api/share/${token}`;
  const publicUrl = process.env.PUBLIC_URL?.trim();
  const preferredUrl = publicUrl && !publicUrl.includes('localhost')
    ? `${publicUrl.replace(/\/$/, '')}/api/share/${token}`
    : lanUrl;
  const qrCode = await QRCode.toDataURL(preferredUrl, { width: 320, margin: 2, color: { dark: '#0B1020', light: '#E8EAF2' } });
  audit(req.user!.id, 'share.create', req.params.id!, { lanSharing: Boolean(lanAddress) });
  return res.status(201).json({ url: preferredUrl, lanUrl, publicUrl: publicUrl ? `${publicUrl.replace(/\/$/, '')}/api/share/${token}` : null, qrCode, token });
});
app.get('/api/share/:token', async (req, res) => {
  const share = db.prepare(`SELECT s.id,s.password_hash AS passwordHash,s.expires_at AS expiresAt,s.max_downloads AS maxDownloads,s.downloads,
    f.name,f.mime_type AS mimeType,f.size_bytes AS size,f.storage_key AS storageKey FROM shares s JOIN files f ON f.id=s.file_id WHERE s.token=? AND f.deleted_at IS NULL`).get(req.params.token!) as { id: string; passwordHash: string | null; expiresAt: string | null; maxDownloads: number | null; downloads: number; name: string; mimeType: string; size: number; storageKey: string } | undefined;
  if (!share || (share.expiresAt && Date.parse(share.expiresAt) < Date.now()) || (share.maxDownloads !== null && share.downloads >= share.maxDownloads)) return res.status(404).json({ error: 'This Star Link is unavailable.' });
  if (share.passwordHash && !(await bcrypt.compare(String(req.query.password ?? ''), share.passwordHash))) return res.status(401).json({ error: 'A valid share password is required.' });
  db.prepare('UPDATE shares SET downloads=downloads+1 WHERE id=?').run(share.id);
  res.setHeader('Content-Type', share.mimeType);
  return res.download(path.join(storageRoot, share.storageKey), share.name);
});
app.delete('/api/shares/:token', requireAuth, (req: AuthRequest, res) => {
  const result = db.prepare('DELETE FROM shares WHERE token=? AND owner_id=?').run(req.params.token!, req.user!.id);
  if (!result.changes) return res.status(404).json({ error: 'Share link not found.' });
  audit(req.user!.id, 'share.revoke');
  return res.status(204).end();
});
app.get('/api/usage', requireAuth, (req: AuthRequest, res) => {
  const usage = db.prepare('SELECT COALESCE(SUM(size_bytes),0) AS usedBytes, COUNT(*) AS fileCount FROM files WHERE owner_id=? AND deleted_at IS NULL').get(req.user!.id) as { usedBytes: number; fileCount: number };
  const quota = db.prepare('SELECT quota_bytes AS quotaBytes FROM users WHERE id=?').get(req.user!.id) as { quotaBytes: number };
  return res.json({ ...usage, quotaBytes: quota.quotaBytes });
});
app.get('/api/admin/activity', requireAuth, (req: AuthRequest, res) => {
  if (req.user!.role !== 'owner') return res.status(403).json({ error: 'Owner access required.' });
  const events = db.prepare('SELECT id,user_id AS userId,action,target_id AS targetId,details,created_at AS createdAt FROM audit_log ORDER BY id DESC LIMIT 200').all();
  return res.json({ events });
});
const ipv4Addresses = () => Object.values(os.networkInterfaces()).flatMap((addresses) =>
  (addresses ?? []).filter((address) => address.family === 'IPv4' && !address.internal).map((address) => address.address)
);

app.get('/api/network', requireAuth, (_req, res) => {
  const lanAddresses = ipv4Addresses();
  const publicUrl = process.env.PUBLIC_URL?.trim();
  return res.json({
    lanUrl: lanAddresses[0] ? `http://${lanAddresses[0]}:${port}` : `http://localhost:${port}`,
    lanAddresses,
    publicUrl: publicUrl && !publicUrl.includes('localhost') ? publicUrl : null,
    requiresInternet: !publicUrl
  });
});
app.use(express.static(path.resolve('client/dist'), { index: false, maxAge: '1h' }));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  return res.sendFile(path.resolve('client/dist/index.html'));
});
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  return res.status(500).json({ error: 'An unexpected server error occurred.' });
});

const envAdmin = z.object({
  email: z.string().email().max(254),
  password: z.string().min(12).max(128),
  name: z.string().trim().min(1).max(80).default('Vesper Owner')
}).safeParse({
  email: process.env.VESPER_ADMIN_EMAIL,
  password: process.env.VESPER_ADMIN_PASSWORD,
  name: process.env.VESPER_ADMIN_NAME
});

const hasPartialAdminConfig = Boolean(
  process.env.VESPER_ADMIN_EMAIL ||
  process.env.VESPER_ADMIN_PASSWORD ||
  process.env.VESPER_ADMIN_NAME
);

if (!db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  if (hasPartialAdminConfig && !envAdmin.success) {
    throw new Error('VESPER_ADMIN_EMAIL, VESPER_ADMIN_PASSWORD, and VESPER_ADMIN_NAME must be valid. Password must contain at least 12 characters.');
  }
  if (envAdmin.success) {
    (async () => {
      const id = crypto.randomUUID();
      const passwordHash = await bcrypt.hash(envAdmin.data.password, 12);
      db.prepare('INSERT INTO users(id,email,name,password_hash,role,quota_bytes) VALUES(?,?,?,?,?,?)')
        .run(id, envAdmin.data.email.toLowerCase(), envAdmin.data.name, passwordHash, 'owner', defaultQuotaBytes);
      audit(id, 'instance.setup.env');
    })();
  }
}

app.listen(port, '0.0.0.0', () => console.log(`VESPER API listening on port ${port}`));
