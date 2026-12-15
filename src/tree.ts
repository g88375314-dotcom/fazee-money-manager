import { all, batch, run } from './db';
import { nextSalary, period, status } from './budget';
import { icons } from './icons';
import { sheet } from './udhaar';
import { uiConfirm, uiPrompt, uiSay } from './ui';

type Ctx = { esc: (s: unknown) => string; rs: (p: number) => string; now: () => string; refresh: () => Promise<void> };
const open = new Set<string>(['total']);
const paisa = (s: string) => Math.round(Number(s.replace(/,/g, '') || NaN) * 100);
const shortDate = (s: string) => new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export async function budgetTree(box: HTMLElement, c: Ctx) {
  const today = c.now().slice(0, 10);
  const { day, from, to } = await period(today);
  const cats = await all("SELECT id, name, parent, hidden FROM categories WHERE COALESCE(kind,'')!='income' ORDER BY name");
  const budgets = await status(today);
  const live = budgets.filter((b) => b.active);
  const upcoming = budgets.filter((b) => b.upcoming);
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
    const tone = level === 0 && limit ? (used > limit ? 'neg' : percent >= 80 ? 'warn' : 'pos') : '';
    const meterCls = used > limit ? 'over' : percent >= 80 ? 'warn' : '';
    return `<div class="budget level${level}" ${tone ? `data-tone="${tone}"` : ''}><button class="head" data-open="${key}" aria-expanded="${open.has(key)}">
      <span><b>${c.esc(name)} ${open.has(key) ? '▴' : '▾'}</b><small>${c.rs(limit)}</small></span>
      <span class="meter ${meterCls}"><i style="width:${Math.min(100, Math.max(0, percent))}%"></i>
        <u style="left:${passed}%" title="Today"></u><em>${percent}%</em></span>
      <span class="figures"><span>Spent ${c.rs(used)}</span><span>${used > limit ? 'Over ' + c.rs(used - limit) : c.rs(limit - used) + ' left'}</span></span>
      </button>${open.has(key) ? body : ''}</div>`;
  };
  const list = (rows: any[]) => rows.map((t) => `<div class="row"><span><b>${c.rs(t.amount)}</b> · ${c.esc(t.category)}
    <small>${t.date.slice(0, 10)}${t.comment ? ' · ' + c.esc(t.comment) : ''}</small></span>
    <button class="icon-btn sm" data-entry="${t.id}" title="Edit entry" aria-label="Edit entry">${icons.pencil}</button></div>`).join('')
    || '<small>No entries in this period.</small>';

  // Pencil to edit + three-dots menu for rename / + sub-category / remove
  const tools = (id: number | null, group: boolean) => `<div class="budget-tools">
    <button class="icon-btn sm" data-edit="${id}" title="Edit budget" aria-label="Edit budget">${icons.pencil}</button>
    <div class="pop-menu" hidden>
      ${id ? `<button class="icon-btn sm" data-name="${id}" title="Rename category" aria-label="Rename category">${icons.tag}</button>` : ''}
      ${group && id ? `<button class="icon-btn sm" data-add="${id}" title="Add sub-category" aria-label="Add sub-category">${icons.plus}</button>` : ''}
      <button class="icon-btn sm danger" data-remove="${id}" title="Remove budget" aria-label="Remove budget">${icons.trash}</button>
    </div>
    <button class="icon-btn sm" data-menu="1" title="More options" aria-label="More options" aria-expanded="false">${icons.dots}</button>
  </div>`;

  const body = groups.map((x) => line('c' + x.g.id, x.g.name, x.used, x.limit, tools(x.g.id, true)
    + (x.funded.length ? x.funded.map((k) => {
      const rows = entries.filter((t) => t.category_id === k.id);
      return line('c' + k.id, k.name, own(k.id).used, own(k.id).limit, tools(k.id, false) + list(rows), 2);
    }).join('') + list(x.rows.filter((t) => !x.funded.some((k) => k.id === t.category_id))) : list(x.rows)), 1)).join('');
  const limit = overall?.limit ?? assigned;
  const ended = budgets.filter((b) => b.ended);

  const upcomingTotal = upcoming.find((b) => !b.category_id)?.limit
    ?? upcoming.filter((b) => b.category_id).reduce((s, b) => s + b.limit, 0);
  const upcomingCard = upcoming.length ? `<div class="card" data-tone="info">
    <div class="row"><span><h2>Upcoming budgets</h2><small>Total planned: <b class="tone-amt">${c.rs(upcomingTotal)}</b></small></span></div>
    ${upcoming.map((b) => `<div class="upcoming-item">
      <div class="upcoming-info">
        <b>${c.esc(b.name ?? 'Total budget')} · ${c.rs(b.limit)}</b>
        <small>${shortDate(b.from)}${b.end ? ' – ' + shortDate(b.end) : ' onwards'}</small>
      </div>
      <div class="actions">
        <button class="icon-btn sm" data-edit-id="${b.id}" title="Edit budget" aria-label="Edit budget">${icons.pencil}</button>
        <button class="icon-btn sm danger" data-remove-id="${b.id}" title="Remove budget" aria-label="Remove budget">${icons.trash}</button>
      </div>
    </div>`).join('')}
  </div>` : '';

  const unbudgeted = cats.filter((k) => !k.hidden && !own(k.id) && !upcoming.some((u) => u.category_id === k.id));
  const unbudgetedCard = unbudgeted.length ? `<details class="card"><summary><span>Categories without budget (${unbudgeted.length})</span></summary>
    ${unbudgeted.map((k) => {
      const parentName = k.parent ? cats.find((p) => p.id === k.parent)?.name : '';
      return `<div class="row"><span>${parentName ? `${c.esc(parentName)} › ` : ''}<b>${c.esc(k.name)}</b></span>
        <div class="actions">
          <button class="icon-btn sm" data-edit="${k.id}" title="Set budget" aria-label="Set budget">${icons.pencil}</button>
          <div class="pop-menu" hidden>
            <button class="icon-btn sm" data-name="${k.id}" title="Rename" aria-label="Rename">${icons.tag}</button>
            ${!k.parent ? `<button class="icon-btn sm" data-add="${k.id}" title="Add sub-category" aria-label="Add sub-category">${icons.plus}</button>` : ''}
            <button class="icon-btn sm danger" data-delcat="${k.id}" title="Delete category" aria-label="Delete category">${icons.trash}</button>
          </div>
          <button class="icon-btn sm" data-menu="1" title="More options" aria-label="More options" aria-expanded="false">${icons.dots}</button>
        </div></div>`;
    }).join('')}</details>` : '';

  box.innerHTML = `<small>Current period · ${shortDate(from)} – ${shortDate(to)}</small>
    ${line('total', 'Total budget', overall ? overall.used : total(groups.flatMap((x) => x.rows)), limit, body, 0)}
    ${overall ? `<small>Assigned: ${c.rs(assigned)} · ${limit >= assigned ? 'Unassigned' : 'Over total by'}: ${c.rs(Math.abs(limit - assigned))}</small>` : ''}
    ${upcomingCard}
    <div class="actions">
      <button class="primary" data-add="0">${icons.plus} Category</button>
      <button data-edit="null">${icons.pencil} ${overall ? 'Edit total' : 'Set total'}</button>
    </div>
    ${unbudgetedCard}
    ${ended.map((b) => `<div class="row"><small>${c.esc(b.name ?? 'Total')} ended ${b.to}</small>
      <button data-again="${b.id}">${icons.undo} Start again</button></div>`).join('')}`;

  const on = (name: string, fn: (value: string, btn: HTMLButtonElement) => unknown) =>
    box.querySelectorAll<HTMLButtonElement>(`[data-${name}]`).forEach((b) => (b.onclick = () => void fn(b.dataset[name]!, b)));
  const id = (v: string) => (v === 'null' ? null : Number(v));

  on('menu', (_v, b) => {
    const menu = b.parentElement!.querySelector<HTMLElement>('.pop-menu');
    if (!menu) return;
    menu.hidden = !menu.hidden;
    b.setAttribute('aria-expanded', String(!menu.hidden));
  });

  const openBudgetModal = (cat: number | null, existing?: any) => {
    const b = existing ?? own(cat);
    if (!b && cat && cats.some((k) => k.parent === cat && own(k.id))) return uiSay('This total is the sum of its sub-categories. Edit those.');
    const view = sheet(`<h2>${b ? 'Edit' : 'Set'} budget</h2>
      <label>Amount<input name="amount" inputmode="decimal" value="${b ? b.amount / 100 : ''}"></label>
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
  };

  on('open', async (key) => { open.has(key) ? open.delete(key) : open.add(key); await budgetTree(box, c); });
  on('add', (value) => {
    const parent = Number(value) || null;
    const view = document.createElement('div');
    view.className = 'overlay';
    view.innerHTML = `<h2>${parent ? 'New sub-category' : 'New category'}</h2>
      <label>Name<input name="name" placeholder="${parent ? 'e.g. Coffee' : 'e.g. Groceries'}"></label>
      <label>Monthly budget amount (optional)<input name="amount" inputmode="decimal" placeholder="Leave empty or tap Skip"></label>
      <div class="actions">
        <button class="primary ok">Save</button>
        <button class="skip">Skip amount</button>
        <button class="no">Cancel</button>
      </div>`;
    document.body.append(view);
    const get = (n: string) => view.querySelector<HTMLInputElement>(`[name=${n}]`)!.value.trim();
    view.querySelector<HTMLButtonElement>('.no')!.onclick = () => view.remove();

    const saveCat = async (withAmount: boolean) => {
      const name = get('name');
      if (!name) return uiSay('Enter a category name.');
      const rawAmount = get('amount');
      const amount = withAmount && rawAmount ? paisa(rawAmount) : 0;
      if (withAmount && rawAmount && !(amount > 0)) return uiSay('Enter a valid amount above zero, or tap Skip amount.');

      await run('INSERT OR IGNORE INTO categories(name) VALUES(?)', [name]);
      const [cat] = await all('SELECT id FROM categories WHERE lower(name)=lower(?)', [name]);
      if (cat.id === parent || (parent && cats.some((k) => k.parent === cat.id))) return uiSay('That category is already a group.');
      if (amount > 0 && own(cat.id)) return uiSay('It already has a budget. Edit that one.');
      if (amount > 0 && parent && own(parent) && !(await uiConfirm('The group total will become the sum of its sub-categories. Continue?'))) return;

      const ops: { statement: string; values: unknown[] }[] = [
        { statement: 'UPDATE categories SET parent=?, hidden=0 WHERE id=?', values: [parent, cat.id] },
      ];
      if (amount > 0) {
        if (parent) ops.push({ statement: 'DELETE FROM budgets WHERE category_id=?', values: [parent] });
        ops.push({ statement: 'INSERT INTO budgets(category_id,amount,start,rollover) VALUES(?,?,?,0)', values: [cat.id, amount, from] });
      }
      await batch(ops);
      open.add('c' + (parent ?? cat.id));
      view.remove();
      await c.refresh();
    };

    view.querySelector<HTMLButtonElement>('.ok')!.onclick = () => void saveCat(true);
    view.querySelector<HTMLButtonElement>('.skip')!.onclick = () => void saveCat(false);
  });
  on('edit', (value) => openBudgetModal(id(value)));
  on('edit-id', (value) => {
    const b = budgets.find((x) => x.id === Number(value));
    if (b) openBudgetModal(b.category_id ?? null, b);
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
  on('remove-id', async (v) => {
    if (!(await uiConfirm('Remove this upcoming budget?'))) return;
    await run('DELETE FROM budgets WHERE id=?', [Number(v)]);
    await c.refresh();
  });
  on('delcat', async (v) => {
    const cid = Number(v);
    if (!(await uiConfirm('Delete this category? Existing entries will stay uncategorized.'))) return;
    await batch([
      { statement: 'UPDATE transactions SET category_id=NULL WHERE category_id=?', values: [cid] },
      { statement: 'UPDATE categories SET parent=NULL WHERE parent=?', values: [cid] },
      { statement: 'DELETE FROM budgets WHERE category_id=?', values: [cid] },
      { statement: 'DELETE FROM categories WHERE id=?', values: [cid] },
    ]);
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
      <div class="actions"><button class="drop danger">${icons.trash} Delete entry</button></div>`);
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
