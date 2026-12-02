import type { Action, ToolbarState } from '../shared.ts';

declare global {
  interface Window {
    mcmaster: {
      onState(callback: (state: ToolbarState) => void): void;
      act(action: Action, arg?: unknown): void;
    };
  }
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $<HTMLSpanElement>('status');
const autoInsert = $<HTMLInputElement>('auto-insert');
const recent = $<HTMLSelectElement>('recent');
const again = $<HTMLButtonElement>('again');
const locate = $<HTMLButtonElement>('locate-cli');
const message = $<HTMLSpanElement>('message');
const folder = $<HTMLButtonElement>('open-folder');
const update = $<HTMLSpanElement>('update');
const updateText = $<HTMLSpanElement>('update-text');

for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-action]')) {
  button.addEventListener('click', () => window.mcmaster.act(button.dataset.action as Action));
}
autoInsert.addEventListener('change', () => window.mcmaster.act('set-auto-insert', autoInsert.checked));
recent.addEventListener('change', () => (again.disabled = recent.value === ''));
again.addEventListener('click', () => recent.value && window.mcmaster.act('insert-again', recent.value));

window.mcmaster.onState((s) => {
  $<HTMLButtonElement>('back').disabled = !s.canGoBack;
  $<HTMLButtonElement>('forward').disabled = !s.canGoForward;

  const sc = s.solidcraft;
  status.className = sc.running && sc.cli ? 'on' : 'off';
  status.textContent = !sc.cli ? 'SolidCraft CLI not found' : sc.running ? 'SolidCraft connected' : 'SolidCraft not connected';
  status.title = sc.cli ? `${sc.cli}\nport ${sc.port}` : 'Set SOLIDCRAFT_CLI or use Locate CLI…';
  locate.hidden = sc.cli !== null;

  autoInsert.checked = s.autoInsert;
  folder.title = s.folder;

  const chosen = recent.value;
  recent.replaceChildren(new Option(s.recent.length ? 'Recent parts…' : 'No parts yet', ''));
  for (const p of s.recent) recent.add(new Option(p.label, p.file));
  recent.value = s.recent.some((p) => p.file === chosen) ? chosen : '';
  again.disabled = recent.value === '';

  update.hidden = s.update === null;
  updateText.textContent = s.update ? `Update ${s.update} ready, restart to install` : '';

  message.textContent = s.message?.text ?? '';
  message.title = s.message?.text ?? '';
  message.className = s.message?.kind ?? '';
});
