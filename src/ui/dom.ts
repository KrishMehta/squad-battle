import { crest } from '../emblem';
import type { Device, Leg } from '../contracts';
import { buttonName } from '../controls';

export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const escape = (str: string | number) => String(str).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
export const icon = (shape: string, title = '') => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  (title ? '<title>' + title + '</title>' : '') + '<path d="' + shape + '"/></svg>';
export const icons = {
  left: icon('M14.5 5 7.5 12 14.5 19'), right: icon('M9 5 16 12 9 19'),
  back: icon('M20 12H4m6-6-6 6 6 6'), diamond: icon('M12 2 21 12 12 22 3 12Z M12 8 15 12 12 16 9 12Z'),
  sound: icon('M4 9H7L12 5V19L7 15H4ZM15 8Q20 12 15 16M18 5Q26 12 18 19'),
  mute: icon('M4 9H7L12 5V19L7 15H4ZM16 9L22 15M22 9L16 15'),
  wide: icon('M3 9V4H9M15 4H21V9M21 15V20H15M9 20H3V15'),
  view: icon('M2 12Q12 -2 22 12Q12 26 2 12ZM9 12A3 3 0 1 0 15 12A3 3 0 1 0 9 12'),
  pause: icon('M8 5V19M16 5V19'), map: icon('M2 5 9 3 15 6 22 4V19L15 21 9 18 2 20ZM9 3V18M15 6V21'),
  arrow: icon('M4 12H20M14 6 20 12 14 18'),
  clock: icon('M6 3H18M6 21H18M7 3C7 9 8 9 12 12 8 15 7 15 7 21M17 3C17 9 16 9 12 12 16 15 17 15 17 21'),
  mark: crest()
};
export const rule = '<i class="rule"><i></i></i>';
export const kbd = (text: string, leg: Leg, device: Device) => escape(text).replace(/\{([a-z]+)\}(\s+[a-z]+)?/gi,
  (_, name, rest = '') => {
    const label = buttonName(name, leg, device);
    const repeated = device === 'touch' && rest.trim().toLowerCase() === label.toLowerCase();
    return '<kbd>' + escape(label) + '</kbd>' + (repeated ? '' : rest);
  });
export const button = (key: string, name: string, detail = '', cl = '', disabled = false) =>
  '<button data-key="' + escape(key) + '" class="' + cl + '"' + (disabled ? ' disabled' : '') + '><span>' +
  escape(name) + '</span>' + (detail ? '<small>' + escape(detail) + '</small>' : '') + '</button>';

// Touch browsers normally hide the scroll bar until a swipe has already started.
function markScroll(node: HTMLElement) {
  if (node.hidden || document.body.dataset.input !== 'touch') return;
  for (const list of node.querySelectorAll<HTMLElement>('.scroll, .source-text')) {
    const shown = list.clientHeight, span = list.scrollHeight - shown;
    if (!shown || span < 2) {
      list.style.removeProperty('--thumb');
      continue;
    }
    const size = Math.max(12, shown ** 2 / list.scrollHeight);
    const offset = (shown - size) * Math.min(1, Math.max(0, list.scrollTop / span));
    list.style.setProperty('--thumb', 'var(--line) ' + offset + 'px, var(--gold) ' + offset + 'px ' +
      (offset + size) + 'px, var(--line) ' + (offset + size) + 'px');
  }
}

export function setContents(node: HTMLElement, html: string) {
  const focus = node.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : '';
  const scroll = node.querySelector<HTMLElement>('.scroll');
  const y = scroll?.scrollTop || 0;
  node.innerHTML = html;
  if (focus) node.querySelector<HTMLElement>('[data-key="' + CSS.escape(focus) + '"]')?.focus({ preventScroll: true });
  if (scroll && y) {
    const next = node.querySelector<HTMLElement>('.scroll');
    if (next) next.scrollTop = y;
  }
  if (document.body.dataset.input === 'touch') requestAnimationFrame(() => markScroll(node));
}

export function navigate(node: HTMLElement, dir: string) {
  const items = Array.from(node.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),a[href],summary'))
    .filter(b => b.offsetWidth && b.offsetHeight && !b.closest('[hidden]'));
  if (!items.length) return;
  const focused = document.activeElement as HTMLElement;
  const i = items.indexOf(focused);
  // An explicit default handles Enter and A without moving browser focus on a new screen.
  const fallback = items.find(b => b.matches('[autofocus], .default-action')) ?? items[0];
  const current = i < 0 ? fallback : focused;
  if (dir === 'confirm') { current.click(); return; }
  if ((dir === 'left' || dir === 'right') && current instanceof HTMLInputElement && current.type === 'range') {
    if (dir === 'left') current.stepDown(); else current.stepUp();
    current.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  const delta = dir === 'down' || dir === 'right' ? 1 : -1;
  const next = i < 0 ? (delta > 0 ? fallback : items[items.length - 1]) : items[(i + delta + items.length) % items.length];
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function register(node: HTMLElement, choose: (key: string) => void) {
  const refresh = () => markScroll(node);
  node.addEventListener('scroll', refresh, true);
  node.addEventListener('toggle', refresh, true);
  window.addEventListener('resize', refresh);
  node.addEventListener('click', e => {
    const target = e.target as Element;
    const b = target.closest<HTMLElement>('button[data-key]');
    if (b && !(b instanceof HTMLButtonElement && b.disabled)) choose(b.dataset.key!);
  });
}
