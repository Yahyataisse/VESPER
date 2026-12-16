import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const origin = process.env.VESPER_URL?.replace(/\/$/, '');
const token = process.env.VESPER_TOKEN;
const syncDir = process.env.VESPER_SYNC_DIR;
const interval = Math.max(15_000, Number(process.env.VESPER_SYNC_INTERVAL_MS ?? 60_000));
if (!origin || !token || !syncDir) {
  console.error('Set VESPER_URL, VESPER_TOKEN, and VESPER_SYNC_DIR before starting.');
  process.exit(2);
}
const root = path.resolve(syncDir);
const manifestPath = path.join(root, '.vesper-manifest.json');
await fs.mkdir(root, { recursive: true });
const headers = { Authorization: `Bearer ${token}` };
const digest = async (file) => crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex');
const safeFilename = (name) => path.basename(name.replace(/[\\/\0-\x1f]/g, '_')) || 'unnamed-file';

async function syncOnce() {
  const response = await fetch(`${origin}/api/files`, { headers });
  if (!response.ok) throw new Error(`List request failed with HTTP ${response.status}`);
  const { files } = await response.json();
  let manifest = {};
  try { manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8')); } catch { /* Start a new manifest when absent. */ }
  let changed = false;
  for (const file of files) {
    const localPath = path.join(root, `${file.id}-${safeFilename(file.name)}`);
    const prior = manifest[file.id];
    try {
      const currentHash = await digest(localPath);
      if (prior?.sha256 && currentHash !== prior.sha256) {
        console.warn(`Local edit preserved; not overwriting ${path.basename(localPath)}`);
        continue;
      }
      if (prior && prior.size === file.size && currentHash === prior.sha256) continue;
    } catch { /* The file has not been downloaded yet. */ }
    const download = await fetch(`${origin}/api/files/${encodeURIComponent(file.id)}/download`, { headers });
    if (!download.ok) { console.warn(`Could not download ${file.name} (HTTP ${download.status})`); continue; }
    const bytes = Buffer.from(await download.arrayBuffer());
    const tempPath = `${localPath}.partial`;
    await fs.writeFile(tempPath, bytes, { flag: 'w' });
    await fs.rename(tempPath, localPath);
    manifest[file.id] = { name: file.name, size: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), downloadedAt: new Date().toISOString() };
    changed = true;
    console.log(`Downloaded ${file.name} (${bytes.length} bytes)`);
  }
  if (changed) await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
}

console.log(`VESPER mirror running for ${origin}; destination ${root}`);
for (;;) {
  try { await syncOnce(); } catch (error) { console.error(error instanceof Error ? error.message : error); }
  await new Promise((resolve) => setTimeout(resolve, interval));
}
