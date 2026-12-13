import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';

let db: SQLiteDBConnection;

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
`];

export async function openDb() {
  db = await new SQLiteConnection(CapacitorSQLite).createConnection('fazee', false, 'no-encryption', 1, false);
  await db.open();
  await db.execute('CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);');
  for (let v = Number(await setting('schema') ?? 0); v < migrations.length; v++) {
    await db.execute(`${migrations[v]} INSERT OR REPLACE INTO settings VALUES('schema','${v + 1}');`);
  }
}
export async function all(sql: string, values: unknown[] = []): Promise<any[]> {
  return (await db.query(sql, values)).values ?? [];
}
export async function run(sql: string, values: unknown[] = []) { await db.run(sql, values); }
export async function batch(set: { statement: string; values: unknown[] }[]) { await db.executeSet(set, true); }
export async function setting(key: string): Promise<string | undefined> {
  return (await all('SELECT value FROM settings WHERE key=?', [key]))[0]?.value;
}
