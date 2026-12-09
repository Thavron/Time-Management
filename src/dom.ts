import { formatTimeFinal, formatTimeTyping } from './calc';

export const dialog = document.getElementById('dialog') as HTMLDialogElement;

// ---------- tiny DOM helper ----------

export type Child = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (v === true && !k.startsWith('aria-')) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, String(v));
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

// ---------- time input mask: 700 -> 7:00 -> 07:00 ----------

export function maskTime(input: HTMLInputElement): void {
  input.addEventListener('input', () => (input.value = formatTimeTyping(input.value)));
  input.addEventListener('blur', () => (input.value = formatTimeFinal(input.value)));
}

export function showDialog(...children: Child[]): void {
  dialog.replaceChildren(...(children.filter(Boolean) as Node[]));
  if (!dialog.open) dialog.showModal();
  // A long form can hide its inline error below the fold: bring it into view when it fills.
  dialog.querySelectorAll('.error').forEach((el) =>
    new MutationObserver(() => el.textContent && el.scrollIntoView?.({ block: 'nearest' })).observe(el, { childList: true, characterData: true, subtree: true }),
  );
}

export const closeDialog = () => dialog.close();
// Close on backdrop click only if the press also started there (selecting text must not close it).
let pressedBackdrop = false;
dialog.addEventListener('mousedown', (ev) => (pressedBackdrop = ev.target === dialog));
dialog.addEventListener('click', (ev) => {
  if (ev.target === dialog && pressedBackdrop) dialog.close();
});

let toastTimer: number | undefined;

/** Bottom message with an optional action button (e.g. Undo). One at a time; disappears after 8 s. */
export function toast(message: string, actionLabel?: string, action?: () => void): void {
  document.getElementById('toast')?.remove();
  clearTimeout(toastTimer);
  const el = h('div', { id: 'toast', role: 'status' }, h('span', {}, message));
  if (actionLabel && action) {
    el.append(h('button', { onclick: () => (el.remove(), clearTimeout(toastTimer), action()) }, actionLabel));
  }
  document.body.append(el);
  toastTimer = window.setTimeout(() => el.remove(), 8000);
}
