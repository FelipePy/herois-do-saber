import { aviso, h, ui } from './dom';

/**
 * Comandos do computador (teclado e mouse), configuráveis pelo jogador e guardados neste aparelho.
 * Cada comando é um código: `e.code` do teclado (KeyW, Space, Digit1…) ou Mouse0/Mouse1/Mouse2.
 */
export type ModoComandos = 'arena' | 'castelo';
export type AcaoArena = 'cima' | 'baixo' | 'esquerda' | 'direita' | 'ataque' | 'poder1' | 'poder2' | 'poder3' | 'pergunta' | 'pocao' | 'mochila';
export type AcaoCastelo = 'esquerda' | 'direita' | 'cima' | 'baixo' | 'pular' | 'atacar' | 'magia' | 'dash';
type Mapa = Record<string, string[]>;

const PADRAO: Record<ModoComandos, Mapa> = {
  arena: {
    cima: ['KeyW', 'ArrowUp'], baixo: ['KeyS', 'ArrowDown'], esquerda: ['KeyA', 'ArrowLeft'], direita: ['KeyD', 'ArrowRight'],
    ataque: ['Mouse0'], poder1: ['Digit1', 'KeyJ'], poder2: ['Digit2', 'KeyK'], poder3: ['Mouse3', 'Digit3'],
    pergunta: ['KeyQ'], pocao: ['KeyE'], mochila: ['KeyI', 'Tab'],
  },
  castelo: {
    esquerda: ['KeyA', 'ArrowLeft'], direita: ['KeyD', 'ArrowRight'], cima: ['ArrowUp'], baixo: ['KeyS', 'ArrowDown'],
    pular: ['Space', 'KeyW'], atacar: ['Mouse0', 'KeyJ'], magia: ['Mouse2', 'KeyK'], especial: ['Mouse3', 'KeyE'], ultimate: ['KeyQ', 'Mouse4'], dash: ['ShiftLeft', 'KeyL'],
  },
};

const NOMES: Record<ModoComandos, Record<string, string>> = {
  arena: {
    cima: '⬆️ Andar para cima', baixo: '⬇️ Andar para baixo', esquerda: '⬅️ Andar para a esquerda', direita: '➡️ Andar para a direita',
    ataque: '⚔️ Ataque (segure; mira no mouse)', poder1: '1️⃣ Poder 1 (segure para mirar)', poder2: '2️⃣ Poder 2 (segure para mirar)',
    poder3: '⚡ Superpoder / especial (segure para mirar)', pergunta: '❓ Pergunta', pocao: '🧪 Poção', mochila: '🎒 Mochila',
  },
  castelo: {
    esquerda: '⬅️ Andar para a esquerda', direita: '➡️ Andar para a direita', cima: '⬆️ Olhar para cima', baixo: '⬇️ Descer da tábua (no ar = Pisão)',
    pular: '⤴️ Pular', atacar: '⚔️ Ataque normal (segure; mira no mouse)', magia: '✨ Magia (no mouse, atira no ponteiro)', especial: '⭐ Especial do herói (escudo, cura, explosão…)', ultimate: '🌟 Ultimate (quando a barra enche)', dash: '💨 Dash',
  },
};

const LS = 'rpg.comandos';
let atual: Record<ModoComandos, Mapa> = carregar();
/** true enquanto o menu está esperando uma tecla (o jogo ignora as teclas) */
export let capturando = false;

function carregar(): Record<ModoComandos, Mapa> {
  const base = JSON.parse(JSON.stringify(PADRAO)) as Record<ModoComandos, Mapa>;
  try {
    const salvo = JSON.parse(localStorage.getItem(LS) ?? '{}');
    for (const modo of ['arena', 'castelo'] as ModoComandos[]) {
      for (const acao of Object.keys(base[modo])) {
        const v = salvo?.[modo]?.[acao];
        if (Array.isArray(v) && v.every(x => typeof x === 'string')) base[modo][acao] = v.slice(0, 2);
      }
    }
  } catch { /* sem armazenamento: usa o padrão */ }
  return base;
}
function salvar() { try { localStorage.setItem(LS, JSON.stringify(atual)); } catch { /* ok */ } }

/** Ações ligadas a um código neste modo. */
export function acoesDe(modo: ModoComandos, codigo: string): string[] {
  return Object.entries(atual[modo]).filter(([, cods]) => cods.includes(codigo)).map(([a]) => a);
}
/** A ação está apertada (algum dos seus códigos está no conjunto)? */
export function apertada(modo: ModoComandos, acao: string, apertados: Set<string>) {
  return (atual[modo][acao] ?? []).some(c => apertados.has(c));
}
export function codigosDe(modo: ModoComandos, acao: string) { return atual[modo][acao] ?? []; }

export function nomeCodigo(c: string): string {
  const fixos: Record<string, string> = {
    Mouse0: '🖱️ Esquerdo', Mouse1: '🖱️ Meio', Mouse2: '🖱️ Direito', Mouse3: '🖱️ Auxiliar (lateral)', Mouse4: '🖱️ Auxiliar 2 (lateral)',
    Space: 'Espaço', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Shift', ShiftRight: 'Shift dir.',
    ControlLeft: 'Ctrl', ControlRight: 'Ctrl dir.', AltLeft: 'Alt', Tab: 'Tab', Enter: 'Enter', Backquote: "'", Comma: ',', Period: '.', Semicolon: 'Ç', Slash: ';',
  };
  if (fixos[c]) return fixos[c];
  if (c.startsWith('Key')) return c.slice(3);
  if (c.startsWith('Digit')) return c.slice(5);
  if (c.startsWith('Numpad')) return `Num ${c.slice(6)}`;
  return c;
}

/** Nome bem curto (para etiquetas pequenas, como a barra de habilidades). */
export function nomeCurto(c: string): string {
  const mouse: Record<string, string> = { Mouse0: '🖱 Esq', Mouse1: '🖱 Meio', Mouse2: '🖱 Dir', Mouse3: '🖱 Lat 1', Mouse4: '🖱 Lat 2' };
  return mouse[c] ?? nomeCodigo(c);
}

/** Texto curto com os comandos de uma ação (ex.: "W / ↑"). */
export function textoAcao(modo: ModoComandos, acao: string) {
  return codigosDe(modo, acao).map(nomeCodigo).join(' / ') || '—';
}

/** Dica de rodapé com os comandos atuais. */
export function dicaComandos(modo: ModoComandos): string {
  const t = (a: string) => textoAcao(modo, a);
  if (modo === 'arena') {
    return `Andar: ${t('cima')} ${t('esquerda')} ${t('baixo')} ${t('direita')} · Atacar: ${t('ataque')} · Poderes: ${t('poder1')}, ${t('poder2')}, ${t('poder3')} (segure e solte) · Pergunta: ${t('pergunta')} · Poção: ${t('pocao')} · Mochila: ${t('mochila')} · ⌨️ trocar comandos`;
  }
  return `Andar: ${t('esquerda')} ${t('direita')} · Pular: ${t('pular')} · Atacar: ${t('atacar')} · Magia: ${t('magia')} · Especial: ${t('especial')} · Ultimate: ${t('ultimate')} · Dash: ${t('dash')} · Descer: ${t('baixo')} · ⌨️ trocar comandos`;
}

/**
 * Escuta teclado e mouse do computador e entrega códigos (KeyW, Mouse0…).
 * O mouse só conta quando clicado no jogo (não nos botões da tela).
 */
export function ouvirEntradas(cb: { apertou(codigo: string): void; soltou(codigo: string): void; mouse?(cx: number, cy: number): void }) {
  const apertados = new Set<string>();
  const ignorar = (t: EventTarget | null) => capturando || ['INPUT', 'SELECT', 'TEXTAREA'].includes((t as HTMLElement)?.tagName);
  const kd = (e: KeyboardEvent) => {
    if (ignorar(e.target)) return;
    if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat || apertados.has(e.code)) return;
    apertados.add(e.code);
    cb.apertou(e.code);
  };
  const ku = (e: KeyboardEvent) => { if (apertados.delete(e.code)) cb.soltou(e.code); };
  const pd = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || ignorar(e.target) || (e.target as HTMLElement)?.tagName !== 'CANVAS') return;
    const c = `Mouse${e.button}`;
    if (e.button === 1 || e.button >= 3) e.preventDefault(); // meio: sem rolagem automática; laterais: sem voltar página
    cb.mouse?.(e.clientX, e.clientY);
    if (apertados.has(c)) return;
    apertados.add(c);
    cb.apertou(c);
  };
  const pu = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; const c = `Mouse${e.button}`; if (apertados.delete(c)) cb.soltou(c); };
  const pm = (e: PointerEvent) => { if (e.pointerType === 'mouse') cb.mouse?.(e.clientX, e.clientY); };
  const menu = (e: MouseEvent) => { if ((e.target as HTMLElement)?.tagName === 'CANVAS') e.preventDefault(); };
  // botões laterais do mouse fazem "voltar/avançar" no navegador: durante o jogo não fazem
  const semNavegar = (e: MouseEvent) => { if (e.button >= 3) e.preventDefault(); };
  const blur = () => { for (const c of [...apertados]) { apertados.delete(c); cb.soltou(c); } };
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  window.addEventListener('pointerdown', pd);
  window.addEventListener('pointerup', pu);
  window.addEventListener('pointermove', pm);
  window.addEventListener('contextmenu', menu);
  window.addEventListener('mouseup', semNavegar);
  window.addEventListener('auxclick', semNavegar);
  window.addEventListener('blur', blur);
  return {
    apertados,
    parar() {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('pointerdown', pd);
      window.removeEventListener('pointerup', pu);
      window.removeEventListener('pointermove', pm);
      window.removeEventListener('contextmenu', menu);
      window.removeEventListener('mouseup', semNavegar);
      window.removeEventListener('auxclick', semNavegar);
      window.removeEventListener('blur', blur);
    },
  };
}

// ------------------------------------------------------------------ menu
let aberto: HTMLElement | null = null;
const ouvintes = new Set<() => void>();
/** Avisa quando os comandos mudam (para atualizar as dicas na tela). */
export function aoMudarComandos(f: () => void) { ouvintes.add(f); return () => ouvintes.delete(f); }

export function abrirMenuComandos(modoInicial: ModoComandos = 'arena') {
  if (aberto) return;
  let modo = modoInicial;
  const corpo = h('div', { class: 'comandos-lista' });
  const abas = h('div', { class: 'abas' });
  const fechar = () => {
    capturando = false;
    aberto?.remove(); aberto = null;
    window.removeEventListener('keydown', esc, true);
    ouvintes.forEach(f => f());
  };
  const esc = (e: KeyboardEvent) => { if (!capturando && e.key === 'Escape') { e.preventDefault(); fechar(); } };

  function capturar(acao: string, i: number, botao: HTMLButtonElement) {
    capturando = true;
    botao.textContent = 'Aperte uma tecla ou clique…';
    botao.classList.add('esperando');
    const terminar = (codigo: string | null) => {
      window.removeEventListener('keydown', tecla, true);
      window.removeEventListener('mousedown', clique, true);
      window.removeEventListener('contextmenu', semMenu, true);
      setTimeout(() => { capturando = false; }, 0);
      if (codigo !== null) definir(acao, i, codigo);
      render();
    };
    const tecla = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      if (e.code === 'Escape') return terminar(null);
      if (e.code === 'Backspace' || e.code === 'Delete') return terminar('');
      terminar(e.code);
    };
    const clique = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); terminar(`Mouse${e.button}`); };
    const semMenu = (e: MouseEvent) => e.preventDefault();
    setTimeout(() => {
      window.addEventListener('keydown', tecla, true);
      window.addEventListener('mousedown', clique, true);
      window.addEventListener('contextmenu', semMenu, true);
    }, 0);
  }

  function definir(acao: string, i: number, codigo: string) {
    const mapa = atual[modo];
    if (codigo) {
      // o mesmo código não pode fazer duas coisas no mesmo modo
      for (const [outra, cods] of Object.entries(mapa)) {
        if (outra !== acao && cods.includes(codigo)) {
          mapa[outra] = cods.filter(c => c !== codigo);
          aviso(`${nomeCodigo(codigo)} saiu de "${NOMES[modo][outra]}"`, 'info');
        }
      }
    }
    const lista = [...(mapa[acao] ?? [])];
    if (codigo) lista[i] = codigo; else lista.splice(i, 1);
    mapa[acao] = [...new Set(lista.filter(Boolean))].slice(0, 2);
    salvar();
  }

  function render() {
    abas.replaceChildren(...(['arena', 'castelo'] as ModoComandos[]).map(m => h('button', {
      class: `aba${m === modo ? ' sel' : ''}`, onclick: () => { modo = m; render(); },
    }, m === 'arena' ? '⚔️ Arena' : '🏰 Castelo')));
    corpo.replaceChildren(...Object.keys(PADRAO[modo]).map(acao => {
      const cods = atual[modo][acao] ?? [];
      const botoes = [0, 1].map(i => {
        const b = h('button', { class: `tecla-btn${cods[i] ? '' : ' vazio'}` }, cods[i] ? nomeCodigo(cods[i]) : '+ adicionar') as HTMLButtonElement;
        b.addEventListener('click', () => { if (!capturando) capturar(acao, i, b); });
        return b;
      });
      return h('div', { class: 'comando' }, h('span', { class: 'nm' }, NOMES[modo][acao]), ...botoes);
    }));
  }

  const modal = h('div', { class: 'modal', style: 'width:min(640px,100%)' },
    h('button', { class: 'fechar', onclick: fechar }, '✕'),
    h('h2', { style: 'margin:0 0 10px;text-align:center' }, '⌨️ Comandos'),
    abas,
    h('div', { class: 'dica', style: 'margin:0 0 8px' }, 'Clique num comando e aperte a tecla ou o botão do mouse que quiser. Esc cancela, Backspace apaga.'),
    corpo,
    h('div', { class: 'linha', style: 'margin-top:12px' },
      h('button', { class: 'botao sec peq', onclick: () => { atual[modo] = JSON.parse(JSON.stringify(PADRAO[modo])); salvar(); render(); } }, '↺ Restaurar padrão'),
      h('button', { class: 'botao verde peq', onclick: fechar }, '✓ Pronto')),
  );
  aberto = h('div', { class: 'fundo-modal bloqueia' }, modal);
  aberto.addEventListener('pointerdown', e => { if (e.target === aberto && !capturando) fechar(); });
  ui().append(aberto);
  window.addEventListener('keydown', esc, true);
  render();
}
