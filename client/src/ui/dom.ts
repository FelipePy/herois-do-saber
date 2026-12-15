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

/** Letreiro grande no meio da tela (chefão chegou, chefão derrotado…). */
export function banner(texto: string, sub = '', ms = 3200) {
  document.querySelector('.banner')?.remove();
  const b = h('div', { class: 'banner' }, h('div', { class: 't' }, texto), sub ? h('div', { class: 's' }, sub) : null);
  ui().append(b);
  setTimeout(() => b.classList.add('sai'), ms - 400);
  setTimeout(() => b.remove(), ms);
}

/** Quadro inicial (x, y) da animação "parado" de cada sprite de herói no atlas. */
const QUADRO_RETRATO: Record<string, [number, number]> = {
  wizzard_m: [128, 164], wizzard_f: [128, 132], knight_m: [128, 100], elf_m: [128, 36], elf_f: [128, 4], ninja: [128, 228],
};

/** Retrato animado (pixel art) de um sprite de herói, para usar nas telas HTML. */
export function retrato(sprite: string, escala = 3) {
  const [x, y] = QUADRO_RETRATO[sprite] ?? QUADRO_RETRATO.wizzard_m;
  return h('span', { class: 'retrato', style: `--x:${x}px;--y:${y}px;--e:${escala};background-image:url(sprites/dungeon.png)` });
}

// ---------- sprites do atlas no HTML (mapa das fases)
type Quadro = { x: number; y: number; w: number; h: number };
let quadros: Record<string, Quadro> | null = null;
let carregando: Promise<void> | null = null;
/** Carrega as posições dos quadros do atlas (uma vez só). */
export function carregarQuadros(): Promise<void> {
  if (quadros) return Promise.resolve();
  carregando ??= fetch('sprites/dungeon.json').then(r => r.json()).then(d => {
    const q: Record<string, Quadro> = {};
    const lista: [string, { frame: Quadro }][] = Array.isArray(d.frames) ? d.frames.map((f: any) => [f.filename, f]) : Object.entries(d.frames);
    for (const [nome, f] of lista) q[nome] = f.frame;
    quadros = q;
  }).catch(() => { carregando = null; });
  return carregando;
}

/** Filtro CSS que aproxima o "tint" do Phaser (pinta o sprite com uma cor). */
export function filtroDaCor(tint?: number): string {
  if (tint === undefined || tint === 0xffffff) return '';
  const r = ((tint >> 16) & 255) / 255, g = ((tint >> 8) & 255) / 255, b = (tint & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const hue = Math.round(h * 60 + 360) % 360;
  return `sepia(1) saturate(${(1.5 + d * 3).toFixed(1)}) hue-rotate(${hue - 40}deg) brightness(${(0.75 + max * 0.35).toFixed(2)})`;
}

/** Sprite animado do atlas (parado), em pixel art, com cor opcional. Vazio se o atlas ainda não carregou. */
export function spriteDom(sprite: string, escala = 2, tint?: number, extra = ''): HTMLElement {
  const q = quadros;
  const base = q && (q[`${sprite}_idle_anim_f0`] ? `${sprite}_idle_anim_f` : q[`${sprite}_anim_f0`] ? `${sprite}_anim_f` : '');
  if (!q || !base) return h('span', { class: `sprite-dom ${extra}` });
  const f0 = q[`${base}0`];
  let n = 1;
  while (q[`${base}${n}`] && n < 8) n++;
  const filtro = filtroDaCor(tint);
  return h('span', {
    class: `sprite-dom ${extra}`,
    style: `--x:${f0.x}px;--y:${f0.y}px;--w:${f0.w}px;--h:${f0.h}px;--n:${n};--e:${escala};background-image:url(sprites/dungeon.png);${filtro ? `filter:${filtro};` : ''}`,
  });
}
