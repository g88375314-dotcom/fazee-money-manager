import './style.css';

type Tab = { id: string; label: string; html: string };

const soon = (text: string, stage: number) =>
  `<div class="empty"><p>${text}</p><small>Arrives in Stage ${stage}</small></div>`;

const tabs: Tab[] = [
  { id: 'chat', label: 'Chat', html: `
    <ul class="balances">
      <li>Bank<b>Rs 0</b></li><li>Cash<b>Rs 0</b></li><li>Emergency<b>Rs 0</b></li>
    </ul>
    <p class="bubble">Soon you can type “Paid 500 cash for petrol” here.</p>
    <div class="composer">
      <input placeholder="Typing opens in Stage 3" disabled>
      <button disabled>Send</button>
    </div>` },
  { id: 'udhaar', label: 'Udhaar', html: soon('Who owes you, and whom you owe.', 4) },
  { id: 'budget', label: 'Budget', html: soon('Plan spending with start and end dates.', 5) },
  { id: 'stats', label: 'Stats', html: soon('Charts and suggestions about your spending.', 6) },
  { id: 'more', label: 'More', html: soon('Settings, backup and Excel export.', 2) },
];

const $ = (id: string) => document.getElementById(id)!;

function show(tab: Tab) {
  $('title').textContent = tab.id === 'chat' ? 'Fazee Money Manager' : tab.label;
  $('screen').innerHTML = tab.html;
  $('tabs').querySelectorAll('button').forEach((b) =>
    b.setAttribute('aria-current', b.dataset.id === tab.id ? 'page' : 'false'));
}

for (const tab of tabs) {
  const button = document.createElement('button');
  button.textContent = tab.label;
  button.dataset.id = tab.id;
  button.onclick = () => show(tab);
  $('tabs').append(button);
}
show(tabs[0]);
