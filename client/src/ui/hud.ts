import type { Room } from 'colyseus.js';
import { CLASSES, PODERES, TEMAS, TEMA_ARENA, alcanceMira, type ClassId, type PowerDef } from '@rpg/shared';
import type { MiraVis, WorldScene } from '../scenes/WorldScene';
import { fmtTempo, h } from './dom';
import { abrirMenuComandos, acoesDe, aoMudarComandos, apertada, dicaComandos, ouvirEntradas } from './comandos';

const ehToque = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

export interface HudAcoes { abrirMochila(): void; melhores(): number }

/** HUD do jogador + controles. Retorna função de atualização. */
export function montarHud(raiz: HTMLElement, room: Room, cena: WorldScene, acoes: HudAcoes) {
  const classe = () => CLASSES[(room.state.players.get(room.sessionId)?.classe ?? 'mago') as ClassId];

  // ---------- topo
  const barraVida = h('i');
  const textoVida = h('b');
  const superFill = [h('b'), h('b'), h('b')];
  const superSeg = superFill.map(b => h('i', {}, b));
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

  // ---------- mira
  const ARRASTE_MAX = 80;
  type Mira = Omit<MiraVis, 'slot'>;
  const poderNoSlot = (slot: 0 | 1 | 2): PowerDef | undefined => {
    const eu = room.state.players.get(room.sessionId);
    return eu ? PODERES[[eu.pw0, eu.pw1, eu.pw2][slot]] : undefined;
  };
  const lancar = (slot: 0 | 1 | 2, m: Mira | null) => {
    if (m?.manual) room.send('poder', { slot, dx: m.dx, dy: m.dy, dist: m.dist });
    else room.send('poder', { slot });
  };

  /** Botão-alavanca: aperta, arrasta para mirar (aparece a mira no chão) e solta para lançar.
   *  Soltar sem arrastar = mira automática no inimigo mais perto. */
  function alavanca(el: HTMLElement, pino: HTMLElement, aoMudar: (m: Mira) => void, aoSoltar: (m: Mira | null) => void) {
    let id: number | null = null, x0 = 0, y0 = 0;
    let m: Mira = { dx: 0, dy: 0, dist: 0, manual: false };
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (id !== null) return;
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY;
      el.setPointerCapture(e.pointerId);
      el.classList.add('mirando');
      m = { dx: 0, dy: 0, dist: 0, manual: false };
      aoMudar(m);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0, dy = e.clientY - y0, d = Math.hypot(dx, dy);
      m = d > 14 ? { dx: dx / d, dy: dy / d, dist: Math.min(1, d / ARRASTE_MAX), manual: true } : { dx: 0, dy: 0, dist: 0, manual: false };
      const k = Math.min(d, ARRASTE_MAX) * 0.35;
      pino.style.transform = d > 14 ? `translate(${(dx / d) * k}px, ${(dy / d) * k}px)` : '';
      aoMudar(m);
    });
    const fim = (e: PointerEvent, cancelou: boolean) => {
      if (e.pointerId !== id) return;
      id = null;
      el.classList.remove('mirando');
      pino.style.transform = '';
      aoSoltar(cancelou ? null : m);
    };
    el.addEventListener('pointerup', e => fim(e, false));
    el.addEventListener('pointercancel', e => fim(e, true));
  }

  // ---------- botões de ação
  const mkPoder = (slot: 0 | 1 | 2, tecla: string) => {
    const cd = h('div', { class: 'cd' });
    const num = h('div', { class: 'num' });
    const ic = h('span', { class: 'pino' });
    const b = h('button', { class: `poder${slot === 2 ? ' super-btn' : ''}` }, ic, cd, num, h('span', { class: 'tecla' }, tecla));
    alavanca(b, ic,
      m => { cena.mira = { slot, ...m }; },
      m => { cena.mira = null; if (m) lancar(slot, m); });
    return { b, cd, num, ic };
  };
  const p0 = mkPoder(0, '1'), p1 = mkPoder(1, '2'), p2 = mkPoder(2, '3');

  // ataque básico: segurar para atirar; arrastar para escolher a direção
  const icAtaque = h('span', { class: 'pino' }, '⚔️');
  const btnAtaque = h('button', { class: 'poder ataque', title: 'Ataque (segure)' }, icAtaque);
  let ultAtaque = '';
  const enviarAtaque = (ativo: boolean, m: Mira | null) => {
    const chave = !ativo ? 'off' : m?.manual ? `${m.dx.toFixed(2)},${m.dy.toFixed(2)}` : 'auto';
    if (chave === ultAtaque) return;
    ultAtaque = chave;
    room.send('atacar', ativo && m?.manual ? { ativo, dx: m.dx, dy: m.dy } : { ativo });
  };
  alavanca(btnAtaque, icAtaque,
    m => { cena.mira = { slot: -1, ...m }; enviarAtaque(true, m); },
    () => { cena.mira = null; enviarAtaque(false, null); });
  const qtdPocao = h('span', { class: 'qtd' });
  const btnPergunta = h('button', { class: 'poder peq', title: 'Pergunta (Q)' }, '❓', h('span', { class: 'tecla' }, 'Q'));
  const btnPocao = h('button', { class: 'poder peq', title: 'Poção (E)' }, '🧪', qtdPocao, h('span', { class: 'tecla' }, 'E'));
  btnPergunta.addEventListener('pointerdown', e => { e.preventDefault(); room.send('pedirPergunta'); });
  btnPocao.addEventListener('pointerdown', e => { e.preventDefault(); room.send('pocao'); });
  const acoesBox = h('div', { class: 'acoes' }, btnPergunta, btnPocao, h('span'), h('span'), p0.b, p1.b, p2.b, btnAtaque);
  if (!ehToque()) btnAtaque.classList.add('oculto');

  const centro = h('div', { class: 'estado-meio' });
  const chefeNome = h('div', { class: 'nm' });
  const chefeVida = h('i');
  const chefeTexto = h('b');
  const chefeBox = h('div', { class: 'chefe-barra oculto' }, chefeNome, h('div', { class: 'b' }, chefeVida, chefeTexto),
    h('div', { class: 'dica' }, 'Ajude a derrotar o chefão para ganhar um item especial!'));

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

  // ---------- computador: teclado e mouse configuráveis (menu ⌨️ Comandos)
  let mouse: { cx: number; cy: number } | null = null;
  const miraMouse = (slot: -1 | 0 | 1 | 2): Mira => {
    const eu = cena.minhaPos();
    if (!mouse || !eu) return { dx: 0, dy: 0, dist: 0, manual: false };
    const w = cena.telaParaMundo(mouse.cx, mouse.cy);
    const dx = w.x - eu.x, dy = w.y - eu.y, d = Math.hypot(dx, dy) || 1;
    const def = slot === -1 ? classe().basico : poderNoSlot(slot);
    const alc = def ? (def.kind === 'projetil' ? def.alcance ?? 400 : alcanceMira(def)) : 0;
    return { dx: dx / d, dy: dy / d, dist: alc > 0 ? Math.min(1, d / alc) : 1, manual: true };
  };
  const SLOT_ACAO: Record<string, 0 | 1 | 2> = { poder1: 0, poder2: 1, poder3: 2 };
  let teclaMira: 0 | 1 | 2 | null = null;
  const entradas = ouvirEntradas({
    mouse: (cx, cy) => { mouse = { cx, cy }; },
    apertou: codigo => {
      if (document.querySelector('.fundo-modal')) return; // modal aberto trata as próprias teclas
      for (const a of acoesDe('arena', codigo)) {
        if (a in SLOT_ACAO) teclaMira = SLOT_ACAO[a];
        if (a === 'pergunta') room.send('pedirPergunta');
        if (a === 'pocao') room.send('pocao');
        if (a === 'mochila') acoes.abrirMochila();
      }
    },
    soltou: codigo => {
      for (const a of acoesDe('arena', codigo)) {
        if (a in SLOT_ACAO && teclaMira === SLOT_ACAO[a]) {
          lancar(teclaMira, miraMouse(teclaMira));
          teclaMira = null;
          cena.mira = null;
        }
      }
    },
  });
  const teclas = entradas.apertados;
  const segura = (a: string) => apertada('arena', a, teclas);

  const btnComandos = h('button', { class: 'btn-redondo', title: 'Comandos do teclado e mouse', onclick: () => abrirMenuComandos('arena') }, '⌨️');
  const dica = h('div', { class: 'teclas-dica' }, dicaComandos('arena'));
  const pararDica = aoMudarComandos(() => { dica.textContent = dicaComandos('arena'); });
  const elementos: HTMLElement[] = [topo, acoesBox, centro, chefeBox];
  if (ehToque()) elementos.unshift(joy);
  else { elementos.push(dica); topo.querySelector('.hud-dir')?.prepend(btnComandos); }
  raiz.append(...elementos);

  // envio do movimento (só quando muda, no máx. 20x/s)
  let ultimo = { x: 0, y: 0 }, ultimoEnvio = 0;
  function lerMovimento() {
    let x = vetorJoy.x, y = vetorJoy.y;
    if (segura('esquerda')) x -= 1;
    if (segura('direita')) x += 1;
    if (segura('cima')) y -= 1;
    if (segura('baixo')) y += 1;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    if (document.querySelector('.fundo-modal.bloqueia')) { x = 0; y = 0; }
    x = Math.round(x * 20) / 20; y = Math.round(y * 20) / 20;
    cena.input2 = { x, y };
    // mira do computador
    if (!ehToque()) {
      const atacando = segura('ataque');
      if (teclaMira !== null) cena.mira = { slot: teclaMira, ...miraMouse(teclaMira) };
      else if (atacando) cena.mira = { slot: -1, ...miraMouse(-1) };
      else if (cena.mira?.slot === -1) cena.mira = null;
      if (atacando && !document.querySelector('.fundo-modal.bloqueia')) enviarAtaque(true, miraMouse(-1));
      else enviarAtaque(false, null);
    }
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
    if (st.chefe) {
      const b = st.monsters.get(st.chefe);
      if (b) { ctx.fillStyle = '#ff3355'; ctx.beginPath(); ctx.arc(b.x * sx, b.y * sy, 6, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.fillStyle = '#ffe066';
    st.orbes?.forEach((o: any) => { ctx.beginPath(); ctx.arc(o.x * sx, o.y * sy, 3, 0, Math.PI * 2); ctx.fill(); });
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
    superSeg.forEach((s, i) => {
      s.classList.toggle('on', eu.superCarga >= i + 1);
      superFill[i].style.width = `${Math.max(0, Math.min(1, eu.superCarga - i)) * 100}%`;
    });
    moedas.textContent = `🪙 ${eu.moedas}`;
    pocoes.textContent = `🧪 ${eu.pocoes}`;
    qtdPocao.textContent = String(eu.pocoes);

    if (st.etapa === 'fase' && st.emChefe) fase.textContent = `Fase ${st.fase}/${st.numFases} · 👑 Chefão`;
    else if (st.etapa === 'fase') fase.textContent = `Fase ${st.fase}/${st.numFases} · ${TEMAS[st.tema]?.nome ?? ''}`;
    else if (st.etapa === 'loja') fase.textContent = '🛒 Loja';
    else if (st.etapa === 'arena') fase.textContent = `⚔️ ${TEMA_ARENA.nome}${st.tempo > 0 ? ' · zona fecha em' : ''}`;
    tempo.textContent = st.etapa === 'arena' && st.tempo <= 0 ? '🔥' : fmtTempo(st.tempo);
    tempo.classList.toggle('alerta', st.tempo > 0 && st.tempo <= 10);

    const setPoder = (pw: typeof p0, i: 0 | 1, cdAtual: number, cdMax: number) => {
      const def = poderNoSlot(i) ?? c.poderes[i];
      pw.ic.textContent = def.icone;
      pw.b.title = def.nome;
      pw.cd.style.setProperty('--p', `${Math.min(100, (cdAtual / Math.max(0.1, cdMax)) * 100)}%`);
      pw.num.textContent = cdAtual > 0 ? String(Math.ceil(cdAtual)) : '';
    };
    setPoder(p0, 0, eu.cd0, eu.cdMax0);
    setPoder(p1, 1, eu.cd1, eu.cdMax1);
    const sup = poderNoSlot(2) ?? c.poderes[2];
    p2.ic.textContent = sup.icone;
    p2.b.title = `${sup.nome} (Superpoder)`;
    p2.b.classList.toggle('vazio', eu.superCarga < 3);
    p2.num.textContent = eu.superCarga < 3 ? `${Math.floor(eu.superCarga)}/3` : '';

    const chefe = st.chefe ? st.monsters.get(st.chefe) : null;
    chefeBox.classList.toggle('oculto', !chefe);
    if (chefe) {
      chefeNome.textContent = `👑 ${st.chefeNome}`;
      chefeVida.style.width = `${Math.max(0, chefe.vida / Math.max(1, chefe.vidaMax)) * 100}%`;
      chefeTexto.textContent = `${Math.ceil(Math.max(0, chefe.vida))} / ${chefe.vidaMax}`;
    }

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
      entradas.parar();
      pararDica();
      if (ultAtaque && ultAtaque !== 'off') room.send('atacar', { ativo: false });
      cena.mira = null;
      cena.input2 = { x: 0, y: 0 };
    },
  };
}
