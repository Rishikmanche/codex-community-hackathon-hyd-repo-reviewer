import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';
import { config } from '../config.js';

const require = createRequire(import.meta.url);
const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = config.dataDir || path.resolve(__dirname, '../../.data');
const dbPath = path.join(dataDir, 'analyses.sqlite');

let db;

function ensureDatabase() {
  if (!db) {
    throw new Error('Database has not been initialized yet.');
  }

  return db;
}

function persist() {
  const binaryArray = ensureDatabase().export();
  fs.writeFileSync(dbPath+'.tmp', Buffer.from(binaryArray));
  fs.renameSync(dbPath+'.tmp', dbPath);
}

export async function initDatabase() {
  fs.mkdirSync(dataDir, { recursive: true });

  const SQL = await initSqlJs({
    locateFile: () => wasmPath,
  });

  const existingBytes = fs.existsSync(dbPath) ? fs.readFileSync(dbPath) : null;
  db = existingBytes ? new SQL.Database(existingBytes) : new SQL.Database();

  db.run(`
    CREATE TABLE IF NOT EXISTS analyses (
      id TEXT PRIMARY KEY,
      repo_full_name TEXT NOT NULL,
      repo_url TEXT NOT NULL,
      generated_at TEXT NOT NULL,
      payload TEXT NOT NULL
    )
  `);

  persist();

  return { dbPath };
}

export function saveAnalysis(result) {
  const statement = ensureDatabase().prepare(`
    INSERT OR REPLACE INTO analyses (id, repo_full_name, repo_url, generated_at, payload)
    VALUES (?, ?, ?, ?, ?)
  `);

  statement.run([
    result.id,
    result.repo.fullName,
    result.repo.url,
    result.generatedAt,
    JSON.stringify(result),
  ]);
  statement.free();

  persist();
  return result;
}

export function getAnalysisById(id) {
  const statement = ensureDatabase().prepare(`
    SELECT payload
    FROM analyses
    WHERE id = ?
    LIMIT 1
  `);

  statement.bind([id]);

  let result = null;
  if (statement.step()) {
    const row = statement.getAsObject();
    result = JSON.parse(row.payload);
  }

  statement.free();
  return result;
}
