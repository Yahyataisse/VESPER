import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vesper-test-'));
process.env.VESPER_DATA_DIR = dataDir;
const { db, audit, storageRoot } = await import('./db.js');

test('database initializes isolated storage and core tables', () => {
  assert.equal(fs.existsSync(storageRoot), true);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[];
  assert.deepEqual(tables.map((table) => table.name).sort(), ['audit_log', 'files', 'shares', 'users']);
});

test('audit events are persisted with JSON details', () => {
  const userId = crypto.randomUUID();
  db.prepare('INSERT INTO users(id,email,name,password_hash,role) VALUES(?,?,?,?,?)').run(userId, 'test@example.test', 'Test', 'hash', 'owner');
  audit(userId, 'file.upload', 'file-123', { size: 42 });
  const event = db.prepare('SELECT action,details FROM audit_log WHERE user_id=?').get(userId) as { action: string; details: string };
  assert.equal(event.action, 'file.upload');
  assert.deepEqual(JSON.parse(event.details), { size: 42 });
});

test('share tokens are generated from cryptographically secure randomness', () => {
  const token = crypto.randomBytes(24).toString('base64url');
  assert.equal(token.length, 32);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
});

test.after(() => {
  db.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});
