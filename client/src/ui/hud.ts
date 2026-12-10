import type { Room } from 'colyseus.js';
import { CLASSES, NUM_FASES, TEMAS, TEMA_ARENA, type ClassId } from '@rpg/shared';
import type { WorldScene } from '../scenes/WorldScene';
import { fmtTempo, h } from './dom';

const ehToque = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

export interface HudAcoes { abrirMochila(): void; melhores(): number }

/** HUD do jogador + controles. Retorna função de atualização. */
export function montarHud(raiz: HTMLElement, room: Room, cena: WorldScene, acoes: HudAcoes) {
  const classe = () => CLASSES[(room.state.players.get(room.sessionId)?.classe ?? 'mago') as ClassId];

  // ---------- topo
  const barraVida = h('i');
  const textoVida = h('b');
  const superSeg = [h('i'), h('i'), h('i')];
  const moedas = h('span');
  const pocoes = h('span');
  const fase = h('div', { class: 'fase' });
  const tempo = h('div', { class: 'tempo' });
  const mini = h('canvas', { class: 'minimapa', width: 150, height: 100 });
  const selo = h('span', { class: 'selo oculto' });
  const btnMochila = h('button', { class: 'btn-redondo', title: 'Mochila (I)', onclick: () => acoes.abrirMochila() }, '🎒', selo);
  const topo = h('div', { class: 'hud-topo' },
    h('div', { class: 'painel' },
      h('div', { class: 'barra' }, barraVida, textoVida),
      h('div', { class: 'super', title: 'Superpoder' }, ...superSeg),
      h('div', { class: 'info' }, moedas, pocoes),
    ),
    h('div', { class: 'painel relogio' }, fase, tempo),
    h('div', { class: 'hud-dir' }, btnMochila, mini),
  );

  // ---------- botões de ação
  const mkPoder = (slot: 0 | 1 | 2, tecla: string) => {
    const cd = h('div', { class: 'cd' });
    const num = h('div', { class: 'num' });
    const ic = h('span');
    const b = h('button', { class: `poder${slot === 2 ? ' super-btn' : ''}` }, ic, cd, num, h('span', { class: 'tecla' }, tecla));
    b.addEventListener('pointerdown', e => { e.preventDefault(); room.send('poder', { slot }); });
    return { b, cd, num, ic };
  };
  const p0 = mkPoder(0, '1'), p1 = mkPoder(1, '2'), p2 = mkPoder(2, '3');
  const qtdPocao = h('span', { class: 'qtd' });
  const btnPergunta = h('button', { class: 'poder peq', title: 'Pergunta (Q)' }, '❓', h('span', { class: 'tecla' }, 'Q'));
  const btnPocao = h('button', { class: 'poder peq', title: 'Poção (E)' }, '🧪', qtdPocao, h('span', { class: 'tecla' }, 'E'));
  btnPergunta.addEventListener('pointerdown', e => { e.preventDefault(); room.send('pedirPergunta'); });
  btnPocao.addEventListener('pointerdown', e => { e.preventDefault(); room.send('pocao'); });
  const acoesBox = h('div', { class: 'acoes' }, btnPergunta, btnPocao, h('span'), p0.b, p1.b, p2.b);

  const centro = h('div', { class: 'estado-meio' });

  // ---------- joystick
  const joy = h('div', { class: 'joystick' });
  const base = h('div', { class: 'joy-base oculto' });
  const pino = h('div', { class: 'joy-pino oculto' });
  const fantasma = h('div', { class: 'joy-fantasma' }, 'arraste aqui para andar');
  joy.append(fantasma, base, pino);
  let joyId: number | null = null, jx = 0, jy = 0;
  const vetorJoy = { x: 0, y: 0 };
  joy.addEventListener('pointerdown', e => {
    joyId = e.pointerId; jx = e.clientX; jy = e.clientY;
    joy.setPointerCapture(e.pointerId);
    const r = joy.getBoundingClientRect();
    fantasma.classList.add('oculto');
    for (const el of [base, pino]) { el.classList.remove('oculto'); el.style.left = `${jx - r.left}px`; el.style.top = `${jy - r.top}px`; }
  });
  joy.addEventListener('pointermove', e => {
    if (e.pointerId !== joyId) return;
    const r = joy.getBoundingClientRect();
    let dx = e.clientX - jx, dy = e.clientY - jy;
    const d = Math.hypot(dx, dy), max = 55;
    if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
    pino.style.left = `${jx - r.left + dx}px`; pino.style.top = `${jy - r.top + dy}px`;
    const forca = Math.min(1, d / max);
    vetorJoy.x = d > 8 ? (dx / Math.max(1, Math.hypot(dx, dy))) * forca : 0;
    vetorJoy.y = d > 8 ? (dy / Math.max(1, Math.hypot(dx, dy))) * forca : 0;
  });
  const soltar = (e: PointerEvent) => {
    if (e.pointerId !== joyId) return;
    joyId = null; vetorJoy.x = vetorJoy.y = 0;
    base.classList.add('oculto'); pino.classList.add('oculto');
    fantasma.classList.remove('oculto');
  };
  joy.addEventListener('pointerup', soltar);
  joy.addEventListener('pointercancel', soltar);

  // ---------- teclado
  const teclas = new Set<string>();
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (e.repeat && !['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) return;
    teclas.add(k);
    if (document.querySelector('.fundo-modal')) return; // modal aberto trata as próprias teclas
    if (k === '1' || k === 'j') room.send('poder', { slot: 0 });
    if (k === '2' || k === 'k') room.send('poder', { slot: 1 });
    if (k === '3' || k === 'l') room.send('poder', { slot: 2 });
    if (k === 'q') room.send('pedirPergunta');
    if (k === 'e') room.send('pocao');
    if (k === 'i' || k === 'tab') { e.preventDefault(); acoes.abrirMochila(); }
  };
  const onKeyUp = (e: KeyboardEvent) => teclas.delete(e.key.toLowerCase());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => teclas.clear());

  const elementos: HTMLElement[] = [topo, acoesBox, centro];
  if (ehToque()) elementos.unshift(joy);
  else elementos.push(h('div', { class: 'teclas-dica' }, 'Andar: WASD/setas · Poderes: 1 2 3 · Pergunta: Q · Poção: E · Mochila: I'));
  raiz.append(...elementos);

  // envio do movimento (só quando muda, no máx. 20x/s)
  let ultimo = { x: 0, y: 0 }, ultimoEnvio = 0;
  function lerMovimento() {
    let x = vetorJoy.x, y = vetorJoy.y;
    if (teclas.has('a') || teclas.has('arrowleft')) x -= 1;
    if (teclas.has('d') || teclas.has('arrowright')) x += 1;
    if (teclas.has('w') || teclas.has('arrowup')) y -= 1;
    if (teclas.has('s') || teclas.has('arrowdown')) y += 1;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    if (document.querySelector('.fundo-modal.bloqueia')) { x = 0; y = 0; }
    x = Math.round(x * 20) / 20; y = Math.round(y * 20) / 20;
    cena.input2 = { x, y };
    const agora = performance.now();
    if ((x !== ultimo.x || y !== ultimo.y) && agora - ultimoEnvio > 50) {
      ultimo = { x, y }; ultimoEnvio = agora;
      room.send('mover', { x, y });
    }
  }
  const intervaloMov = setInterval(lerMovimento, 33);

  // minimapa
  const ctx = mini.getContext('2d')!;
  function desenharMini() {
    const st = room.state;
    const sx = mini.width / st.mapaW, sy = mini.height / st.mapaH;
    ctx.clearRect(0, 0, mini.width, mini.height);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 0, mini.width, mini.height);
    if (st.etapa === 'arena') {
      ctx.strokeStyle = '#ff5a6e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(st.zonaX * sx, st.zonaY * sy, st.zonaR * sx, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = '#ffc21a';
    st.chests.forEach((c: any) => { ctx.fillRect(c.x * sx - 3, c.y * sy - 3, 6, 6); });
    st.players.forEach((p: any) => {
      if (!p.vivo || p.efeitos.includes('invis') && p.id !== room.sessionId) return;
      ctx.fillStyle = p.cor;
      ctx.beginPath(); ctx.arc(p.x * sx, p.y * sy, p.id === room.sessionId ? 5 : 3, 0, Math.PI * 2); ctx.fill();
      if (p.id === room.sessionId) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
    });
  }

  let tick = 0;
  function atualizar() {
    const st = room.state;
    const eu = st.players.get(room.sessionId);
    if (!eu) return;
    const c = classe();
    const pct = Math.max(0, eu.vida / Math.max(1, eu.vidaMax));
    barraVida.style.width = `${pct * 100}%`;
    textoVida.textContent = `❤️ ${Math.ceil(Math.max(0, eu.vida))} / ${eu.vidaMax}`;
    superSeg.forEach((s, i) => s.classList.toggle('on', eu.superCarga > i));
    moedas.textContent = `🪙 ${eu.moedas}`;
    pocoes.textContent = `🧪 ${eu.pocoes}`;
    qtdPocao.textContent = String(eu.pocoes);

    if (st.etapa === 'fase') fase.textContent = `Fase ${st.fase}/${NUM_FASES} · ${TEMAS[st.tema]?.nome ?? ''}`;
    else if (st.etapa === 'loja') fase.textContent = '🛒 Loja';
    else if (st.etapa === 'arena') fase.textContent = `⚔️ ${TEMA_ARENA.nome}${st.tempo > 0 ? ' · zona fecha em' : ''}`;
    tempo.textContent = st.etapa === 'arena' && st.tempo <= 0 ? '🔥' : fmtTempo(st.tempo);
    tempo.classList.toggle('alerta', st.tempo > 0 && st.tempo <= 10);

    const setPoder = (pw: typeof p0, i: 0 | 1, cdAtual: number, cdMax: number) => {
      pw.ic.textContent = c.poderes[i].icone;
      pw.b.title = c.poderes[i].nome;
      pw.cd.style.setProperty('--p', `${Math.min(100, (cdAtual / Math.max(0.1, cdMax)) * 100)}%`);
      pw.num.textContent = cdAtual > 0 ? String(Math.ceil(cdAtual)) : '';
    };
    setPoder(p0, 0, eu.cd0, eu.cdMax0);
    setPoder(p1, 1, eu.cd1, eu.cdMax1);
    p2.ic.textContent = c.poderes[2].icone;
    p2.b.title = `${c.poderes[2].nome} (Superpoder)`;
    p2.b.classList.toggle('vazio', eu.superCarga < 3);
    p2.num.textContent = eu.superCarga < 3 ? `${eu.superCarga}/3` : '';

    const emCombate = st.etapa === 'fase' || st.etapa === 'arena';
    acoesBox.classList.toggle('oculto', !emCombate || eu.fantasma);
    joy.classList.toggle('oculto', st.etapa === 'podio');

    let msg = '';
    if (st.pausado) msg = '⏸️ Jogo pausado';
    else if (eu.fantasma) msg = '👻 Você é um fantasminha — assista!';
    else if (!eu.vivo) msg = '💫 Você caiu! Voltando já já…';
    else if (st.etapa === 'arena' && st.tempo > 0 && st.tempo <= 3) msg = 'A zona vai fechar! Fique dentro do círculo!';
    centro.textContent = msg;

    const n = acoes.melhores();
    selo.textContent = n ? `⬆${n}` : '';
    selo.classList.toggle('oculto', !n);

    if (++tick % 3 === 0) desenharMini();
  }

  return {
    atualizar,
    destruir() {
      clearInterval(intervaloMov);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      cena.input2 = { x: 0, y: 0 };
    },
  };
}
