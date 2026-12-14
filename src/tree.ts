import { all, batch, run } from './db';
import { nextSalary, period, status } from './budget';
import { sheet } from './udhaar';
import { uiConfirm, uiPrompt, uiSay } from './ui';

type Ctx = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string; refresh: () => Promise<void> };
const open = new Set<string>(['total']);
const paisa = (s: string) => Math.round(Number(s.replace(/,/g, '') || NaN) * 100);

export async function budgetTree(box: HTMLElement, c: Ctx) {
  const today = c.now().slice(0, 10);
  const { day, from, to } = await period(today);
  const cats = await all("SELECT id, name, parent FROM categories WHERE COALESCE(kind,'')!='income' ORDER BY name");
  const budgets = await status(today);
  const live = budgets.filter((b) => b.active);
  const own = (id: number | null) => live.find((b) => b.category_id === id);
  const entries = await all(`SELECT t.*, COALESCE(g.name,'Other') category FROM transactions t LEFT JOIN categories g ON g.id=t.category_id
    WHERE t.deleted=0 AND t.type IN('expense','fee','refund') AND substr(t.date,1,10) BETWEEN ? AND ? ORDER BY t.date DESC`, [from, to]);
  const total = (list: any[]) => list.reduce((s, t) => s + (t.type === 'refund' ? -t.amount : t.amount), 0);
  const passed = Math.min(100, Math.max(0, ((Date.parse(today) - Date.parse(from)) / (Date.parse(to) - Date.parse(from) || 1)) * 100));

  // A group with budgeted sub-categories is their sum.
  const groups = cats.filter((x) => !x.parent).map((g) => {
    const kids = cats.filter((k) => k.parent === g.id);
    const funded = kids.filter((k) => own(k.id));
    const mine = own(g.id);
    const ids = [g.id, ...kids.map((k) => k.id)];
    const rows = entries.filter((t) => ids.includes(t.category_id));
    return { g, kids, funded, rows, limit: funded.length ? funded.reduce((s, k) => s + own(k.id).limit, 0) : mine?.limit ?? 0,
      used: mine && !funded.length ? mine.used : total(rows), shown: !!mine || funded.length > 0 };
  }).filter((x) => x.shown);
  const assigned = groups.reduce((s, x) => s + x.limit, 0);
  const overall = own(null);

  const line = (key: string, name: string, used: number, limit: number, body: string, level: number) => {
    const percent = limit ? Math.round((used / limit) * 100) : 0;
    return `<div class="budget level${level}"><button class="head" data-open="${key}" aria-expanded="${open.has(key)}">
      <span><b>${c.esc(name)}</b> ${open.has(key) ? '▴' : '▾'}<small>${c.rs(limit)}</small></span>
      <span class="meter ${used > limit ? 'over' : ''}"><i style="width:${Math.min(100, Math.max(0, percent))}%"></i>
        <u style="left:${passed}%" title="Today"></u><em>${percent}%</em></span>
      <span class="figures"><span>${c.rs(used)}</span><span>${used > limit ? 'Excess ' + c.rs(used - limit) : c.rs(limit - used)}</span></span>
      </button>${open.has(key) ? body : ''}</div>`;
  };
  const list = (rows: any[]) => rows.map((t) => `<div class="row"><span>${c.rs(t.amount)} ${c.esc(t.category)}
    <small>${t.date.slice(0, 10)} ${c.esc(t.comment)}</small></span><button data-entry="${t.id}">Edit</button></div>`).join('')
    || '<small>No entries in this period.</small>';
  const tools = (id: number | null, group: boolean) => `<div class="chips"><button data-edit="${id}">Edit budget</button>
    ${id ? `<button data-name="${id}">Rename</button>` : ''}${group && id ? `<button data-add="${id}">+ Sub-category</button>` : ''}
    <button data-remove="${id}">Remove</button></div>`;

  const body = groups.map((x) => line('c' + x.g.id, x.g.name, x.used, x.limit, tools(x.g.id, true)
    + (x.funded.length ? x.funded.map((k) => {
      const rows = entries.filter((t) => t.category_id === k.id);
      return line('c' + k.id, k.name, own(k.id).used, own(k.id).limit, tools(k.id, false) + list(rows), 2);
    }).join('') + list(x.rows.filter((t) => !x.funded.some((k) => k.id === t.category_id))) : list(x.rows)), 1)).join('');
  const limit = overall?.limit ?? assigned;
  const ended = budgets.filter((b) => b.ended);

  box.innerHTML = `<small>Period ${from} to ${to}. The line on each bar is today.</small>
    ${line('total', 'Total budget', overall ? overall.used : total(groups.flatMap((x) => x.rows)), limit, body, 0)}
    ${overall ? `<small>Assigned to categories: ${c.rs(assigned)}. ${limit >= assigned ? 'Unassigned' : 'Over total by'}: ${c.rs(Math.abs(limit - assigned))}</small>` : ''}
    <div class="chips"><button class="primary" data-add="0">+ Category</button>
      <button data-edit="null">${overall ? 'Edit total' : 'Set fixed total'}</button></div>
    ${ended.map((b) => `<small>${c.esc(b.name ?? 'Total')} ended ${b.to} <button data-again="${b.id}">Start again</button></small>`).join('')}`;

  const on = (name: string, fn: (value: string) => unknown) =>
    box.querySelectorAll<HTMLButtonElement>(`[data-${name}]`).forEach((b) => (b.onclick = () => void fn(b.dataset[name]!)));
  const id = (v: string) => (v === 'null' ? null : Number(v));

  on('open', async (key) => { open.has(key) ? open.delete(key) : open.add(key); await budgetTree(box, c); });
  on('add', async (value) => {
    const parent = Number(value) || null;
    const name = (await uiPrompt(parent ? 'Sub-category name' : 'Category name'))?.trim();
    if (!name) return;
    const amount = paisa((await uiPrompt(`Monthly amount for ${name}`)) ?? '');
    if (!(amount > 0)) return uiSay('Enter an amount above zero.');
    await run('INSERT OR IGNORE INTO categories(name) VALUES(?)', [name]);
    const [cat] = await all('SELECT id FROM categories WHERE name=?', [name]);
    if (cat.id === parent || (parent && cats.some((k) => k.parent === cat.id))) return uiSay('That category is already a group.');
    if (own(cat.id)) return uiSay('It already has a budget. Edit that one.');
    if (parent && own(parent) && !(await uiConfirm('The group total will become the sum of its sub-categories. Continue?'))) return;
    await batch([
      { statement: 'UPDATE categories SET parent=? WHERE id=?', values: [parent, cat.id] },
      ...(parent ? [{ statement: 'DELETE FROM budgets WHERE category_id=?', values: [parent] }] : []),
      { statement: 'INSERT INTO budgets(category_id,amount,start,rollover) VALUES(?,?,?,0)', values: [cat.id, amount, from] },
    ]);
    open.add('c' + (parent ?? cat.id));
    await c.refresh();
  });
  on('edit', async (value) => {
    const cat = id(value);
    const b = own(cat);
    if (!b && cat && cats.some((k) => k.parent === cat && own(k.id))) return uiSay('This total is the sum of its sub-categories. Edit those.');
    const view = sheet(`<h2>${b ? 'Edit' : 'Set'} budget</h2>
      <label>Monthly amount<input name="amount" inputmode="decimal" value="${b ? b.amount / 100 : ''}"></label>
      <label>Start date<input name="start" type="date" value="${b?.start ?? from}"></label>
      <label>End date (optional)<input name="end" type="date" value="${b?.end ?? ''}"></label>
      <label>Carry unused money forward<select name="roll"><option value="0">No</option><option value="1" ${b?.rollover ? 'selected' : ''}>Yes</option></select></label>`);
    const get = (n: string) => view.querySelector<HTMLInputElement>(`[name=${n}]`)!.value;
    view.querySelector<HTMLButtonElement>('.ok')!.onclick = async () => {
      const [amount, start, end] = [paisa(get('amount')), get('start'), get('end') || null];
      if (!(amount > 0) || !start || (end && end < start)) return uiSay('Check the amount and dates.');
      const values = [amount, start, end, Number(get('roll'))];
      await run(b ? 'UPDATE budgets SET amount=?, start=?, end=?, rollover=? WHERE id=?'
        : 'INSERT INTO budgets(amount,start,end,rollover,category_id) VALUES(?,?,?,?,?)', [...values, b ? b.id : cat]);
      view.remove();
      await c.refresh();
    };
  });
  on('name', async (v) => {
    const old = cats.find((x) => x.id === Number(v));
    const name = (await uiPrompt('New name', old.name))?.trim();
    if (!name) return;
    if (cats.some((x) => x.id !== old.id && x.name.toLowerCase() === name.toLowerCase())) return uiSay('That name is already used.');
    await run('UPDATE categories SET name=? WHERE id=?', [name, old.id]);
    await c.refresh();
  });
  on('remove', async (v) => {
    if (!(await uiConfirm('Remove this budget? Categories and entries stay.'))) return;
    const ids = [id(v), ...(id(v) ? cats.filter((k) => k.parent === id(v)).map((k) => k.id) : [])];
    await batch(ids.map((x) => ({ statement: 'DELETE FROM budgets WHERE category_id IS ?', values: [x] })));
    await c.refresh();
  });
  on('again', async (v) => {
    const b = budgets.find((x) => x.id === Number(v));
    await run('UPDATE budgets SET start=?, end=NULL WHERE id=?', [nextSalary(b.to, day), b.id]);
    await c.refresh();
  });
  on('entry', (v) => {
    const t = entries.find((x) => x.id === Number(v));
    const view = sheet(`<h2>Edit entry</h2><label>Amount<input name="amount" inputmode="decimal" value="${t.amount / 100}"></label>
      <label>Category<select name="cat">${cats.map((x) => `<option value="${x.id}" ${x.id === t.category_id ? 'selected' : ''}>${c.esc(x.name)}</option>`).join('')}</select></label>
      <label>Note<input name="note" value="${c.esc(t.comment)}"></label><label>Date<input name="date" type="datetime-local" value="${t.date}"></label>
      <button class="drop">Delete entry</button>`);
    const get = (n: string) => view.querySelector<HTMLInputElement>(`[name=${n}]`)!.value;
    const done = async (sql: string, values: unknown[]) => { await run(sql, values); view.remove(); await c.refresh(); };
    view.querySelector<HTMLButtonElement>('.ok')!.onclick = () => {
      if (!(paisa(get('amount')) > 0) || !get('date')) return void uiSay('Check the amount and date.');
      done('UPDATE transactions SET amount=?, category_id=?, comment=?, date=? WHERE id=?',
        [paisa(get('amount')), get('cat'), get('note'), get('date'), t.id]);
    };
    view.querySelector<HTMLButtonElement>('.drop')!.onclick = async () => {
      if (await uiConfirm('Delete this entry?')) await done('UPDATE transactions SET deleted=1 WHERE id=?', [t.id]);
    };
  });
}
