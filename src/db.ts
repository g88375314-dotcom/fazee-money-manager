import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import initSqlJs, { Database, SqlValue } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';

let db: SQLiteDBConnection;
let webDb: Database | null = null;

// Add new migrations at the END; never edit an old one.
const migrations = [`
CREATE TABLE accounts(id INTEGER PRIMARY KEY, name TEXT NOT NULL, opening INTEGER NOT NULL DEFAULT 0);
CREATE TABLE categories(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, hidden INTEGER NOT NULL DEFAULT 0);
CREATE TABLE transactions(id INTEGER PRIMARY KEY, type TEXT NOT NULL, amount INTEGER NOT NULL,
  from_acc INTEGER, to_acc INTEGER, category_id INTEGER, comment TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
INSERT INTO accounts(id,name) VALUES(1,'Bank'),(2,'Cash'),(3,'Emergency Fund');
INSERT INTO categories(name) VALUES('Food'),('Transport'),('Bills'),('Shopping'),('Health'),('Salary'),('Other');
`, `
CREATE TABLE messages(id INTEGER PRIMARY KEY, text TEXT NOT NULL, created TEXT NOT NULL, status TEXT NOT NULL);
CREATE TABLE learned(word TEXT PRIMARY KEY, category TEXT NOT NULL);
ALTER TABLE transactions ADD COLUMN message_id INTEGER;
`, `
CREATE TABLE people(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, due TEXT);
ALTER TABLE transactions ADD COLUMN person_id INTEGER;
`, `
CREATE TABLE budgets(id INTEGER PRIMARY KEY, category_id INTEGER, amount INTEGER NOT NULL, start TEXT NOT NULL, end TEXT, rollover INTEGER NOT NULL);
CREATE TABLE recurring(id INTEGER PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL, category_id INTEGER, acc INTEGER, next TEXT NOT NULL, day INTEGER NOT NULL);
CREATE TABLE goals(id INTEGER PRIMARY KEY, name TEXT NOT NULL, target INTEGER NOT NULL, saved INTEGER NOT NULL);
`, `
ALTER TABLE messages ADD COLUMN ai TEXT;
`, `
CREATE TABLE shortcuts(word TEXT PRIMARY KEY, text TEXT NOT NULL);
`, `
CREATE TABLE receipts(tx INTEGER PRIMARY KEY, data TEXT NOT NULL);
`, `
ALTER TABLE accounts ADD COLUMN hidden INTEGER;
ALTER TABLE transactions ADD COLUMN settles INTEGER;
`, `
CREATE TABLE notes(id INTEGER PRIMARY KEY, text TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE dictionary(word TEXT PRIMARY KEY, meaning TEXT NOT NULL);
`, `
ALTER TABLE categories ADD COLUMN kind TEXT;
UPDATE categories SET kind='income' WHERE name='Salary';
UPDATE categories SET kind='both' WHERE name='Other';
INSERT OR IGNORE INTO categories(name,kind) VALUES('Gift','income'),('Business','income');
`, `
ALTER TABLE categories ADD COLUMN parent INTEGER;
`, `
ALTER TABLE accounts ADD COLUMN kind TEXT NOT NULL DEFAULT 'bank';
ALTER TABLE accounts ADD COLUMN credit_limit INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN statement_day INTEGER NOT NULL DEFAULT 1;
ALTER TABLE accounts ADD COLUMN due_day INTEGER NOT NULL DEFAULT 20;
ALTER TABLE accounts ADD COLUMN apr INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN min_pay_pct INTEGER NOT NULL DEFAULT 5;
ALTER TABLE accounts ADD COLUMN card_last4 TEXT NOT NULL DEFAULT '';
UPDATE accounts SET kind='cash' WHERE id=2;
UPDATE accounts SET kind='savings' WHERE id=3;
`, `
CREATE TABLE card_installments(
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  total_amount INTEGER NOT NULL,
  monthly_amount INTEGER NOT NULL,
  total_months INTEGER NOT NULL,
  paid_months INTEGER NOT NULL DEFAULT 0,
  category_id INTEGER,
  due_day INTEGER NOT NULL DEFAULT 1,
  start_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  notes TEXT NOT NULL DEFAULT ''
);
ALTER TABLE transactions ADD COLUMN installment_id INTEGER;
`];

const IDB_NAME = 'fazee-web-db';
const IDB_STORE = 'sqlite';
const IDB_KEY = 'fazee';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadWebDbBytes(): Promise<Uint8Array | null> {
  try {
    const idb = await openIdb();
    return await new Promise((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result instanceof Uint8Array ? req.result : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

let saveQueue: Promise<void> = Promise.resolve();
function saveWebDb(): Promise<void> {
  if (!webDb) return Promise.resolve();
  saveQueue = saveQueue.then(async () => {
    if (!webDb) return;
    try {
      const bytes = webDb.export();
      const idb = await openIdb();
      await new Promise<void>((resolve) => {
        const tx = idb.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(bytes, IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignore storage quota/availability errors in restricted contexts.
    }
  });
  return saveQueue;
}

const INDEX_SQL = `
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(deleted, date);
CREATE INDEX IF NOT EXISTS idx_tx_from ON transactions(deleted, from_acc);
CREATE INDEX IF NOT EXISTS idx_tx_to ON transactions(deleted, to_acc);
CREATE INDEX IF NOT EXISTS idx_tx_person ON transactions(deleted, person_id);
CREATE INDEX IF NOT EXISTS idx_tx_msg ON transactions(deleted, message_id);
`;

const clean = (values: unknown[]): SqlValue[] =>
  values.map((v) => (v === undefined ? null : (v as SqlValue)));

export async function openDb() {
  if (Capacitor.isNativePlatform()) {
    db = await new SQLiteConnection(CapacitorSQLite).createConnection('fazee', false, 'no-encryption', 1, false);
    await db.open();
    await db.execute('CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);');
    for (let v = Number(await setting('schema') ?? 0); v < migrations.length; v++) {
      await db.execute(`${migrations[v]} INSERT OR REPLACE INTO settings VALUES('schema','${v + 1}');`);
    }
    await db.execute(INDEX_SQL);
    return;
  }

  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const saved = await loadWebDbBytes();
  webDb = saved ? new SQL.Database(saved) : new SQL.Database();
  webDb.exec('CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);');
  const start = Number(await setting('schema') ?? 0);
  for (let v = start; v < migrations.length; v++) {
    webDb.exec(`${migrations[v]} INSERT OR REPLACE INTO settings VALUES('schema','${v + 1}');`);
  }
  webDb.exec(INDEX_SQL);
  if (start < migrations.length || !saved) await saveWebDb();
}

export async function all(sql: string, values: unknown[] = []): Promise<any[]> {
  if (webDb) {
    const stmt = webDb.prepare(sql);
    const params = clean(values);
    if (params.length) stmt.bind(params);
    const rows: any[] = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
  }
  return (await db.query(sql, values)).values ?? [];
}

export async function run(sql: string, values: unknown[] = []) {
  if (webDb) {
    const params = clean(values);
    if (params.length) webDb.run(sql, params);
    else webDb.run(sql);
    await saveWebDb();
    return;
  }
  await db.run(sql, values);
}

export async function batch(set: { statement: string; values: unknown[] }[]) {
  if (webDb) {
    webDb.run('BEGIN TRANSACTION;');
    try {
      for (const item of set) {
        const params = clean(item.values ?? []);
        if (params.length) webDb.run(item.statement, params);
        else webDb.run(item.statement);
      }
      webDb.run('COMMIT;');
    } catch (e) {
      webDb.run('ROLLBACK;');
      throw e;
    }
    await saveWebDb();
    return;
  }
  await db.executeSet(set, true);
}

export async function setting(key: string): Promise<string | undefined> {
  return (await all('SELECT value FROM settings WHERE key=?', [key]))[0]?.value;
}
