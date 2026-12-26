import { Capacitor } from '@capacitor/core';
import { uiConfirm } from './ui';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { all, batch, run, setting } from './db';

const tables: Record<string, string[]> = {
  accounts: ['id', 'name', 'opening', 'hidden', 'kind', 'credit_limit', 'statement_day', 'due_day', 'apr', 'min_pay_pct', 'card_last4'],
  categories: ['id', 'name', 'hidden', 'kind', 'parent'],
  transactions: ['id', 'type', 'amount', 'from_acc', 'to_acc', 'category_id', 'comment', 'date', 'deleted', 'message_id', 'person_id', 'settles'],
  people: ['id', 'name', 'due'],
  budgets: ['id', 'category_id', 'amount', 'start', 'end', 'rollover'],
  recurring: ['id', 'name', 'amount', 'category_id', 'acc', 'next', 'day'],
  goals: ['id', 'name', 'target', 'saved'],
  messages: ['id', 'text', 'created', 'status', 'ai'],
  learned: ['word', 'category'],
  shortcuts: ['word', 'text'],
  receipts: ['tx', 'data'],
  notes: ['id', 'text', 'updated'],
  dictionary: ['word', 'meaning'],
  settings: ['key', 'value'],
};

export async function backup() {
  const data: Record<string, unknown> = { app: 'fazee', version: 1 };
  for (const t of Object.keys(tables)) data[t] = await all(`SELECT * FROM ${t}`);
  const filename = `fazee-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const json = JSON.stringify(data);
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({
      path: filename,
      data: json, directory: Directory.Cache, encoding: Encoding.UTF8,
    });
    await Share.share({ title: 'Fazee backup', files: [uri] });
  } else {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
  await run("INSERT OR REPLACE INTO settings VALUES('last_backup',?)", [String(Date.now())]);
}

export async function restore(file: File | undefined): Promise<boolean> {
  if (!file) return false;
  let data: any;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('Could not read backup file. Make sure it is valid JSON.');
  }
  if (!data || typeof data !== 'object' || data.app !== 'fazee' || data.version !== 1
    || !['accounts', 'categories', 'transactions', 'settings'].every((t) => Array.isArray(data[t])))
    throw new Error('This is not a Fazee backup file.');
  if (!await uiConfirm('Replace ALL current data with this backup?')) return false;
  const set: { statement: string; values: unknown[] }[] = [];
  for (const [t, cols] of Object.entries(tables)) {
    const rows = data[t] ?? [];
    if (!Array.isArray(rows)) throw new Error(`Invalid "${t}" section in backup file.`);
    set.push({ statement: `DELETE FROM ${t}`, values: [] });
    for (const row of rows) { // older backups lack new tables
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      set.push({
        statement: `INSERT INTO ${t}(${cols}) VALUES(${cols.map(() => '?')})`,
        values: cols.map((c) => {
          if (row[c] !== undefined && row[c] !== null) return row[c];
          if (t === 'accounts') {
            if (c === 'kind') return row.id === 2 ? 'cash' : row.id === 3 ? 'savings' : 'bank';
            if (c === 'statement_day') return 1;
            if (c === 'due_day') return 20;
            if (c === 'min_pay_pct') return 5;
            if (c === 'card_last4') return '';
            if (c === 'credit_limit' || c === 'apr') return 0;
          }
          return null;
        }),
      });
    }
  }
  // keep the current schema number, even when restoring an older backup
  const schema = await setting('schema');
  if (schema !== undefined && schema !== null)
    set.push({ statement: "INSERT OR REPLACE INTO settings VALUES('schema',?)", values: [schema] });
  await batch(set); // one transaction: all or nothing
  return true;
}
