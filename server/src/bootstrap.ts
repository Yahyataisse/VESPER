import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

const envFile = [path.resolve(process.cwd(), '.env'), path.resolve(process.cwd(), '..', '.env')]
  .find((candidate) => fs.existsSync(candidate));
if (envFile) dotenv.config({ path: envFile });

await import('./index.js');
