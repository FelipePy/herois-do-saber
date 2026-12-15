import type { Room } from 'colyseus.js';
import { CLASSE_CASTELO, FASES_CASTELO, HABILIDADES, type Habilidade } from '@rpg/shared';
import type { PlatScene } from '../scenes/PlatScene';
import { fmtTempo, h } from './dom';
import { abrirMenuComandos, acoesDe, aoMudarComandos, apertada, codigosDe, dicaComandos, nomeCurto, ouvirEntradas } from './comandos';

const ehToque = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

/** HUD do modo Castelo: corações, moedas, habilidades, tempo e controles. */
export function montarHudCastelo(raiz: HTMLElement, room: Room, cena: PlatScene) {
  const coracoes = h('div', { class: 'coracoes' });
  const moedas = h('span');
  const vidasTime = h('span', { class: 'vidas-time', title: 'Vidas do time: quando acabarem, é fim de jogo' });
  const tempo = h('div', { class: 'tempo' });
  const faseTxt = h('div', { class: 'fase' });
  const minhaClasse = () => CLASSE_CASTELO[(room.state.players.get(room.sessionId)?.classe ?? 'mago') as keyof typeof CLASSE_CASTELO];
  const especialTopo = h('span', { class: 'esp-topo' });
  const ultFill = h('i');
  const ultTopo = h('div', { class: 'ult-barra', title: 'Ultimate' }, ultFill, h('b'));
  const habs = (Object.keys(HABILIDADES) as Habilidade[]).map(k => h('span', { class: 'hab bloqueada', title: HABILIDADES[k].nome }, HABILIDADES[k].icone));
  const topo = h('div', { class: 'hud-topo' },
    h('div', { class: 'painel' }, coracoes, ultTopo, h('div', { class: 'info' }, vidasTime, moedas)),
    h('div', { class: 'painel relogio' }, faseTxt, tempo),
    h('div', { class: 'painel habs' }, ...habs, especialTopo),
  );
  const chefeNome = h('div', { class: 'nm' });
  const chefeVida = h('i');
  // rastro laranja: mostra quanto a vida caiu e desce devagar logo depois
  const chefeRastro = h('s', { class: 'rastro' });
  const chefeBarra = h('div', { class: 'b' }, chefeRastro, chefeVida, h('b'));
  const chefeBox = h('div', { class: 'chefe-barra oculto' }, chefeNome, chefeBarra);
  let chefeUltVida = -1;
  const centro = h('div', { class: 'estado-meio' });

  // ---------- toque: joystick à esquerda, botões à direita
  const joy = h('div', { class: 'joystick' });
  const base = h('div', { class: 'joy-base oculto' });
  const pino = h('div', { class: 'joy-pino oculto' });
  const fantasma = h('div', { class: 'joy-fantasma' }, 'arraste para andar');
  joy.append(fantasma, base, pino);
  const vetorJoy = { x: 0, y: 0 };
  let joyId: number | null = null, jx = 0, jy = 0;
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
    vetorJoy.x = Math.abs(dx) > 10 ? dx / max : 0;
    vetorJoy.y = Math.abs(dy) > 18 ? dy / max : 0;
  });
  const soltar = (e: PointerEvent) => {
    if (e.pointerId !== joyId) return;
    joyId = null; vetorJoy.x = vetorJoy.y = 0;
    base.classList.add('oculto'); pino.classList.add('oculto'); fantasma.classList.remove('oculto');
  };
  joy.addEventListener('pointerup', soltar);
  joy.addEventListener('pointercancel', soltar);

  let puloTocado = false;
  const botao = (ic: string, rotulo: string, cls: string, aoApertar: () => void, aoSoltar?: () => void) => {
    const b = h('button', { class: `poder ${cls}` }, ic, h('span', { class: 'tecla' }, rotulo));
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); aoApertar(); });
    if (aoSoltar) { b.addEventListener('pointerup', aoSoltar); b.addEventListener('pointercancel', aoSoltar); }
    return b;
  };
  const btnPulo = botao('⤴️', 'Pular', 'ataque pulo', () => { puloTocado = true; cena.ctrl.segurandoPulo = true; cena.apertar('pular'); }, () => { puloTocado = false; });
  // ---------- celular: botões-alavanca (arrastar o botão mira; soltar sem arrastar = para a frente)
  type Dir = { x: number; y: number } | null;
  /** ponto no mundo na direção arrastada, a partir do herói */
  const pontoNa = (d: Dir) => {
    if (!d) return undefined;
    const eu = cena.minhaPosicao();
    return { x: eu.x + d.x * 300, y: eu.y - 22 + d.y * 300 };
  };
  function alavanca(el: HTMLElement, aoApertar: () => void, aoMudar: (d: Dir) => void, aoSoltar: (d: Dir) => void) {
    let id: number | null = null, x0 = 0, y0 = 0, dir: Dir = null;
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (id !== null) return;
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dir = null;
      el.setPointerCapture(e.pointerId);
      el.classList.add('mirando');
      aoApertar();
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0, dy = e.clientY - y0, l = Math.hypot(dx, dy);
      dir = l > 16 ? { x: dx / l, y: dy / l } : null;
      cena.miraToque = dir;
      aoMudar(dir);
    });
    const fim = (e: PointerEvent, cancelou: boolean) => {
      if (e.pointerId !== id) return;
      id = null;
      el.classList.remove('mirando');
      cena.miraToque = null;
      if (!cancelou) aoSoltar(dir);
      else aoSoltar(null);
    };
    el.addEventListener('pointerup', e => fim(e, false));
    el.addEventListener('pointercancel', e => fim(e, true));
  }
  const deLonge = () => minhaClasse().basico.tipo === 'tiro';

  let ataqueTocado = false;
  let miraAtaqueToque: Dir = null;
  const btnAtaque = h('button', { class: 'poder' }, '⚔️', h('span', { class: 'tecla' }, 'Atacar'));
  alavanca(btnAtaque,
    // de longe: atira na hora e continua enquanto segura; de perto: golpeia ao soltar (na direção arrastada)
    () => { ataqueTocado = deLonge(); miraAtaqueToque = null; if (deLonge()) cena.apertar('atacar'); },
    d => { miraAtaqueToque = d; },
    d => { ataqueTocado = false; miraAtaqueToque = null; if (!deLonge()) cena.apertar('atacar', pontoNa(d)); });
  const icAtaque = btnAtaque.firstChild as Text;
  const icMagia = h('span'), cdMagia = h('div', { class: 'cd' }), numMagia = h('div', { class: 'num' });
  const btnTiro = h('button', { class: 'poder' }, icMagia, cdMagia, numMagia, h('span', { class: 'tecla' }, 'Magia'));
  alavanca(btnTiro, () => {}, () => {}, d => cena.apertar('atirar', pontoNa(d)));
  const icUlt = h('span'), numUlt = h('div', { class: 'num' }), cargaUlt = h('div', { class: 'cd' });
  const btnUlt = h('button', { class: 'poder super-btn ult-btn' }, icUlt, cargaUlt, numUlt, h('span', { class: 'tecla' }, 'Ultimate'));
  // especial e ultimate: arrastar para um lado escolhe para que lado sai
  alavanca(btnUlt, () => {}, () => {}, d => { if (d && Math.abs(d.x) > 0.3) cena.virar(d.x < 0 ? -1 : 1); cena.apertar('ultimate'); });
  const btnDash = botao('💨', 'Dash', 'peq', () => cena.apertar('dash'));
  const icEsp = h('span');
  const cdEsp = h('div', { class: 'cd' });
  const numEsp = h('div', { class: 'num' });
  const btnEsp = h('button', { class: 'poder super-btn' }, icEsp, cdEsp, numEsp, h('span', { class: 'tecla' }, 'Especial'));
  alavanca(btnEsp, () => {}, () => {}, d => { if (d && Math.abs(d.x) > 0.3) cena.virar(d.x < 0 ? -1 : 1); cena.apertar('especial'); });
  const acoes = h('div', { class: 'acoes castelo' }, btnDash, btnUlt, btnTiro, btnEsp, btnAtaque, btnPulo);

  // ---------- computador: teclado e mouse configuráveis (menu ⌨️ Comandos)
  let mouse: { cx: number; cy: number } | null = null;
  const entradas = ouvirEntradas({
    mouse: (cx, cy) => { mouse = { cx, cy }; },
    apertou: codigo => {
      if (document.querySelector('.fundo-modal')) return;
      const doMouse = codigo.startsWith('Mouse') && mouse;
      const mira = doMouse ? cena.telaParaMundo(mouse!.cx, mouse!.cy) : undefined;
      for (const a of acoesDe('castelo', codigo)) {
        if (a === 'pular') { cena.ctrl.segurandoPulo = true; cena.apertar('pular'); }
        if (a === 'atacar') cena.apertar('atacar', mira);
        if (a === 'magia') cena.apertar('atirar', mira);
        if (a === 'dash') cena.apertar('dash');
        if (a === 'especial') cena.apertar('especial');
        if (a === 'ultimate') cena.apertar('ultimate');
      }
    },
    soltou: () => { cena.ctrl.segurandoPulo = puloTocado || segura('pular'); },
  });
  const teclas = entradas.apertados;
  const segura = (a: string) => apertada('castelo', a, teclas);

  const intervalo = setInterval(() => {
    let x = vetorJoy.x, y = vetorJoy.y;
    if (segura('esquerda')) x -= 1;
    if (segura('direita')) x += 1;
    if (segura('cima')) y -= 1;
    if (segura('baixo')) y += 1;
    cena.ctrl.x = Math.max(-1, Math.min(1, x));
    cena.ctrl.y = Math.max(-1, Math.min(1, y));
    cena.ctrl.segurandoPulo = puloTocado || segura('pular');
    // segurar o ataque: heróis de longe continuam atirando (mirando no mouse, se for no mouse)
    cena.ctrl.segurandoAtaque = ataqueTocado || segura('atacar');
    const ataqueNoMouse = codigosDe('castelo', 'atacar').some(c => c.startsWith('Mouse') && teclas.has(c));
    cena.ctrl.mouse = miraAtaqueToque ? pontoNa(miraAtaqueToque)! : ataqueNoMouse && mouse ? cena.telaParaMundo(mouse.cx, mouse.cy) : null;
  }, 16);

  const elementos: HTMLElement[] = [topo, chefeBox, centro, acoes];
  if (ehToque()) elementos.unshift(joy);
  const dica = h('div', { class: 'teclas-dica' }, dicaComandos('castelo'));
  const pararDica = aoMudarComandos(() => { dica.textContent = dicaComandos('castelo'); });
  if (!ehToque()) {
    // no computador: barra de habilidades embaixo, com recarga e a tecla de cada uma
    acoes.classList.add('barra-pc');
    elementos.push(dica);
    topo.append(h('button', { class: 'btn-redondo', title: 'Comandos do teclado e mouse', onclick: () => abrirMenuComandos('castelo') }, '⌨️'));
  }
  // sem telão (jogando só pelo celular/computador): dá para voltar ao mapa das fases daqui
  const btnMapa = h('button', { class: 'btn-redondo oculto', title: 'Voltar ao mapa das fases', onclick: () => confirm('Voltar para o mapa das fases? (o time não perde nada)') && room.send('plat', { t: 'mapa' }) }, '🗺️');
  topo.append(btnMapa);
  raiz.append(...elementos);

  function atualizar() {
    const st = room.state;
    const eu = st.players.get(room.sessionId);
    if (!eu) return;
    const vidaMax = Math.max(1, eu.vidaMax);
    if (coracoes.childElementCount !== vidaMax || coracoes.dataset.v !== String(eu.vida)) {
      coracoes.dataset.v = String(eu.vida);
      coracoes.replaceChildren(...Array.from({ length: vidaMax }, (_, i) => h('span', { class: i < eu.vida ? 'cheio' : 'vazio' }, i < eu.vida ? '❤️' : '🖤')));
    }
    moedas.textContent = `🪙 ${eu.moedas}`;
    vidasTime.textContent = `💖 ×${st.vidasTime}`;
    vidasTime.classList.toggle('ultima', st.vidasTime <= 1);
    tempo.textContent = fmtTempo(st.tempo);
    faseTxt.textContent = FASES_CASTELO[st.fase - 1]?.secreta ? '🌀 Fase secreta' : `🏰 Fase ${st.fase}/${st.numFases}`;
    const liberadas = new Set(String(st.habilidades || '').split(','));
    (Object.keys(HABILIDADES) as Habilidade[]).forEach((k, i) => habs[i].classList.toggle('bloqueada', !liberadas.has(k)));
    btnDash.classList.toggle('oculto', !liberadas.has('dash'));
    btnMapa.classList.toggle('oculto', !!st.temTelao);
    const cl = minhaClasse();
    if (!ehToque()) {
      const rot = (b: HTMLElement, acao: string) => { const t = b.querySelector('.tecla'); if (t) t.textContent = codigosDe('castelo', acao).map(nomeCurto).join(' · ') || '—'; };
      rot(btnTiro, 'magia'); rot(btnEsp, 'especial'); rot(btnUlt, 'ultimate'); rot(btnDash, 'dash');
      numEsp.textContent = eu.cd0 > 0 ? `${Math.ceil(eu.cd0)}s` : '';
    }
    icAtaque.textContent = cl.basico.tipo === 'tiro' ? cl.basico.icone : '⚔️';
    btnAtaque.title = cl.basico.tipo === 'tiro' ? `${cl.basico.nome} (segure para atirar)` : 'Espada';
    icMagia.textContent = cl.magia.icone;
    btnTiro.title = cl.magia.nome;
    cdMagia.style.setProperty('--p', `${Math.min(100, (eu.cd1 / Math.max(0.1, eu.cdMax1)) * 100)}%`);
    numMagia.textContent = eu.cd1 > 0 ? String(Math.ceil(eu.cd1)) : '';
    const carga = Math.min(1, eu.superCarga / 3);
    icUlt.textContent = cl.ultimate.icone;
    btnUlt.title = `${cl.ultimate.nome}: ${cl.ultimate.descricao}`;
    cargaUlt.style.setProperty('--p', `${(1 - carga) * 100}%`);
    numUlt.textContent = carga < 1 ? `${Math.floor(carga * 100)}%` : '';
    btnUlt.classList.toggle('vazio', carga < 1);
    ultFill.style.width = `${carga * 100}%`;
    (ultTopo.lastChild as HTMLElement).textContent = carga >= 1 ? `${cl.ultimate.icone} ULTIMATE PRONTA!` : `${cl.ultimate.icone} ${Math.floor(carga * 100)}%`;
    ultTopo.classList.toggle('pronta', carga >= 1);
    icEsp.textContent = cl.especial.icone;
    btnEsp.title = `${cl.especial.nome}: ${cl.especial.descricao}`;
    cdEsp.style.setProperty('--p', `${Math.min(100, (eu.cd0 / Math.max(0.1, eu.cdMax0)) * 100)}%`);
    numEsp.textContent = eu.cd0 > 0 ? String(Math.ceil(eu.cd0)) : '';
    btnEsp.classList.toggle('vazio', eu.cd0 > 0);
    especialTopo.textContent = `${cl.especial.icone}${eu.cd0 > 0 ? ` ${Math.ceil(eu.cd0)}s` : ' pronto!'}`;
    especialTopo.title = `${cl.papel} · ${cl.especial.nome}: ${cl.especial.descricao}`;
    especialTopo.classList.toggle('pronto', eu.cd0 <= 0);
    const chefe = st.chefe ? st.monsters.get(st.chefe) : null;
    const mostrar = !!chefe && cena.chefeVisivel();
    chefeBox.classList.toggle('oculto', !mostrar);
    if (chefe && mostrar) {
      chefeNome.textContent = `👑 ${st.chefeNome}`;
      const pct = `${(chefe.vida / Math.max(1, chefe.vidaMax)) * 100}%`;
      chefeVida.style.width = pct;
      chefeRastro.style.width = pct;
      if (chefeUltVida >= 0 && chefe.vida < chefeUltVida) {
        chefeBarra.classList.remove('bateu'); void chefeBarra.offsetWidth; chefeBarra.classList.add('bateu');
      }
      chefeUltVida = chefe.vida;
    }
    centro.textContent = st.pausado ? '⏸️ Jogo pausado' : !eu.vivo ? '💫 Você caiu! Voltando na lanterna…' : '';
  }

  return {
    atualizar,
    destruir() {
      clearInterval(intervalo);
      entradas.parar();
      pararDica();
      cena.ctrl.x = cena.ctrl.y = 0; cena.ctrl.segurandoPulo = false;
    },
  };
}
