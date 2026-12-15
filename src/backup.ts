import { Capacitor } from '@capacitor/core';
import { uiConfirm } from './ui';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { all, batch, run, setting } from './db';

const tables: Record<string, string[]> = {
  accounts: ['id', 'name', 'opening', 'hidden'],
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

export async function restore(file: File): Promise<boolean> {
  const data = JSON.parse(await file.text());
  if (data.app !== 'fazee' || data.version !== 1 || !['accounts', 'categories', 'transactions', 'settings'].every((t) => Array.isArray(data[t])))
    throw new Error('This is not a Fazee backup file.');
  if (!await uiConfirm('Replace ALL current data with this backup?')) return false;
  const set: { statement: string; values: unknown[] }[] = [];
  for (const [t, cols] of Object.entries(tables)) {
    set.push({ statement: `DELETE FROM ${t}`, values: [] });
    for (const row of data[t] ?? []) // older backups lack new tables
      set.push({
        statement: `INSERT INTO ${t}(${cols}) VALUES(${cols.map(() => '?')})`,
        values: cols.map((c) => row[c] ?? null),
      });
  }
  // keep the current schema number, even when restoring an older backup
  set.push({ statement: "INSERT OR REPLACE INTO settings VALUES('schema',?)", values: [await setting('schema')] });
  await batch(set); // one transaction: all or nothing
  return true;
}
