type Filho = Node | string | number | null | undefined | false;
type Attrs = Record<string, unknown> & { class?: string; style?: string };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...filhos: (Filho | Filho[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'style') el.setAttribute('style', String(v));
    else if (k in el && typeof v !== 'string') (el as any)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const f of filhos.flat()) {
    if (f === null || f === undefined || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return el;
}

export const ui = () => document.getElementById('ui')!;

export function limpar(el: HTMLElement) {
  while (el.firstChild) el.firstChild.remove();
}

export function aviso(texto: string, tipo: 'info' | 'bom' | 'ruim' = 'info', ms = 2800) {
  let box = document.querySelector('.avisos') as HTMLElement | null;
  if (!box) { box = h('div', { class: 'avisos' }); ui().append(box); }
  const a = h('div', { class: `aviso ${tipo}` }, texto);
  box.append(a);
  while (box.children.length > 3) box.firstChild?.remove();
  setTimeout(() => a.remove(), ms);
}

export const fmtTempo = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
