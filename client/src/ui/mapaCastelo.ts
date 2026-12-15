import type { Room } from 'colyseus.js';
import {
  CLASSES, FASES_CASTELO, HABILIDADES, LOJA_CASTELO, NUM_FASES_CASTELO, NUM_FASES_TOTAL, montarCastelo,
  type ClassId, type FaseCastelo, type Habilidade, type ItemLoja, type TipoMonstro,
} from '@rpg/shared';
import { carregarQuadros, h, retrato, spriteDom } from './dom';

/** Cenário de cada fase (emojis espalhados em volta dela no mapa), em px relativos à fase. */
const CENARIO: Record<string, [string, number, number, number][]> = {
  castelo: [['🌲', -95, -40, 30], ['🌳', -120, 10, 34], ['🌲', 80, 40, 26], ['🏚️', -70, 60, 24], ['🌻', 60, -50, 18]],
  mina: [['⛰️', -110, -30, 40], ['💎', 85, -40, 22], ['🪨', -80, 55, 24], ['⛏️', 95, 40, 20], ['💎', -40, -70, 16]],
  torre: [['☁️', -110, -50, 34], ['☁️', 95, -60, 30], ['🌈', -100, 40, 28], ['🪽', 90, 30, 20]],
  gelo: [['🏔️', -100, -10, 40], ['❄️', 70, -60, 22], ['⛄', 90, 40, 26], ['❄️', -60, 60, 18], ['🧊', -110, 50, 20]],
};
/** Decoração solta pelo mapa (emoji, x%, y%, tamanho). */
const ENFEITES: [string, number, number, number][] = [
  ['🌊', 44, 88, 34], ['🌊', 50, 92, 28], ['🐟', 47, 84, 18], ['🍄', 28, 56, 20], ['🌷', 33, 86, 18], ['🌲', 4, 46, 26], ['🌲', 26, 10, 24],
  ['🦋', 52, 18, 18], ['🌳', 70, 14, 28], ['🐑', 40, 70, 20], ['🌾', 22, 92, 22], ['⛺', 94, 62, 24], ['🌵', 60, 40, 20], ['🗿', 4, 90, 22],
];

/** Caminho suave (curva) passando pelos pontos, em coordenadas do SVG 0..100. */
function curva(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const mx = (a.x + b.x) / 2;
    d += ` C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
  }
  return d;
}

/**
 * Mapa das fases do modo Castelo (estilo "mundo" de jogo de plataforma).
 * Estradas ligam as fases; perto de cada uma aparecem o chefão e os monstros dela (em silhueta enquanto trancada).
 * Fases secretas só aparecem depois que alguém acha o portal escondido delas.
 * O telão escolhe a fase; no celular aparece o mapa e a loja. Sem telão conectado, qualquer jogador escolhe.
 */
export function telaMapa(raiz: HTMLElement, room: Room, ehTelao: boolean) {
  let selecionada = 0;
  const caminho = h('div', { class: 'mapa-caminho' });
  const detalhe = h('div', { class: 'mapa-detalhe painel' });
  const rodape = h('div', { class: 'mapa-rodape' });
  const loja = h('div', { class: 'mapa-loja painel' });
  const minhas = h('div', { class: 'mapa-minhas' });
  const normais = FASES_CASTELO.slice(0, NUM_FASES_CASTELO);

  // estradas (SVG por baixo de tudo)
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.classList.add('mapa-trilha');
  const estrada = (d: string, cls: string) => { const p = document.createElementNS(svgNS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); svg.append(p); return p; };
  const dPrincipal = curva(normais.map(f => f.mapa));
  estrada(dPrincipal, 'borda');
  estrada(dPrincipal, 'chao');
  const estradaFeita = estrada(dPrincipal, 'feita');
  const trilhasSecretas = FASES_CASTELO.map(f => f.secreta ? estrada(curva([FASES_CASTELO[f.secreta.de - 1].mapa, f.mapa]), 'secreta oculto') : null);
  caminho.append(svg);
  for (const [e, x, y, t] of ENFEITES) caminho.append(h('span', { class: 'mapa-enfeite', style: `left:${x}%;top:${y}%;font-size:${t}px` }, e));

  // fases (botão + cenário + chefão + monstros)
  const dioramas: HTMLElement[] = [];
  const nos = FASES_CASTELO.map((f, i) => {
    const n = i + 1;
    const segredos = montarCastelo(n).segredos;
    const diorama = h('div', { class: `mapa-diorama ${f.secreta ? 'secreta' : ''}`, style: `left:${f.mapa.x}%;top:${f.mapa.y}%` });
    dioramas.push(diorama);
    caminho.append(diorama);
    const no = h('button', { class: `mapa-no ${f.secreta ? 'secreta' : ''}`, style: `left:${f.mapa.x}%;top:${f.mapa.y}%`, onclick: () => { selecionada = n; atualizar(); } },
      h('span', { class: 'ic' }, f.icone), h('span', { class: 'nm' }, f.secreta ? f.nome : `${n}. ${f.nome}`), h('span', { class: 'st' }));
    no.dataset.segredos = String(segredos);
    caminho.append(no);
    return no;
  });

  /** Monta o cenário, o chefão e os monstros em volta de uma fase (silhuetas se trancada). */
  function montarDiorama(el: HTMLElement, f: FaseCastelo, trancada: boolean) {
    const esq = f.mapa.x > 75;
    const filhos: HTMLElement[] = [];
    for (const [e, dx, dy, t] of CENARIO[f.tema] ?? []) filhos.push(h('span', { class: 'cena', style: `left:${dx}px;top:${dy}px;font-size:${t}px` }, e));
    if (!f.secreta && f.chefe.sprite) {
      const chefe = spriteDom(f.chefe.sprite, f.chefe.sprite === 'angel' ? 3.2 : f.chefe.sprite === 'necromancer' ? 2.4 : 1.7, f.chefe.tint, trancada ? 'sombra' : '');
      filhos.push(h('span', { class: 'chefe-mapa', style: `left:${esq ? -150 : 78}px;top:-48px`, title: f.chefe.nome }, chefe, h('small', {}, trancada ? '???' : `👑 ${f.chefe.nome}`)));
    }
    const tipos: TipoMonstro[] = ['w', 'j', 'e', 'f', 't'];
    const lista = tipos.flatMap(t => (f.monstros[t] ?? []).slice(0, 1));
    lista.slice(0, 4).forEach((m, i) => {
      filhos.push(h('span', { class: 'monstro-mapa', style: `left:${-58 + i * 34}px;top:48px`, title: trancada ? '???' : m.nome }, spriteDom(m.sprite, 1.3, m.tint, trancada ? 'sombra' : '')));
    });
    el.replaceChildren(...filhos);
  }
  let atlasPronto = false;
  carregarQuadros().then(() => { atlasPronto = true; delete caminho.dataset.v; atualizar(); });

  const podeEscolher = () => ehTelao || !room.state.temTelao;
  const jogar = (n: number) => {
    if (ehTelao) room.send('admin', { acao: 'fase', fase: n });
    else room.send('plat', { t: 'fase', n });
  };

  const titulo = h('div', { class: 'mapa-titulo' }, '🗺️ Mapa das Fases');
  const dica = h('div', { class: 'mapa-dica' });
  raiz.append(h('div', { class: `tela-mapa ${ehTelao ? 'telao' : ''}` },
    h('div', { class: 'mapa-topo' }, titulo, dica),
    h('div', { class: 'mapa-corpo' }, caminho, h('div', { class: 'mapa-lado' }, detalhe, ehTelao ? rodape : h('div', {}, minhas, loja))),
  ));

  function segredosDa(n: number) {
    const abertos = String(room.state.segredos || '').split(';').filter(Boolean);
    return abertos.filter(k => k.startsWith(`${n}:`)).length;
  }

  function atualizar() {
    const st = room.state;
    const faseMax: number = st.faseMax || 1;
    const feitas = new Set(String(st.concluidas || '').split(',').filter(Boolean).map(Number));
    const achadas = new Set(String(st.secretas || '').split(',').filter(Boolean).map(Number));
    const liberada = (n: number) => FASES_CASTELO[n - 1]?.secreta ? achadas.has(n) : n <= faseMax;
    if (!selecionada || !liberada(selecionada)) selecionada = Math.min(faseMax, Math.max(1, ...[...feitas].filter(n => n <= NUM_FASES_CASTELO).map(n => n + 1)));
    // estrada já percorrida (até a última fase liberada) e cenário em volta
    const ass = `${faseMax}|${[...feitas]}|${[...achadas]}|${atlasPronto}`;
    if (caminho.dataset.v !== ass) {
      caminho.dataset.v = ass;
      estradaFeita.setAttribute('d', curva(normais.slice(0, Math.min(faseMax, NUM_FASES_CASTELO)).map(f => f.mapa)));
      FASES_CASTELO.forEach((f, i) => {
        const n = i + 1;
        trilhasSecretas[i]?.classList.toggle('oculto', !achadas.has(n));
        dioramas[i].classList.toggle('oculto', !!f.secreta && !achadas.has(n));
        montarDiorama(dioramas[i], f, !liberada(n));
      });
    }
    nos.forEach((no, i) => {
      const n = i + 1, trancada = !liberada(n), f = FASES_CASTELO[i];
      const total = Number(no.dataset.segredos);
      no.classList.toggle('oculto', !!f.secreta && !achadas.has(n));
      no.classList.toggle('trancada', trancada);
      no.classList.toggle('feita', feitas.has(n));
      no.classList.toggle('sel', n === selecionada);
      (no.querySelector('.st') as HTMLElement).textContent = trancada ? '🔒' : `${feitas.has(n) ? '⭐ ' : ''}💎 ${segredosDa(n)}/${total}`;
      no.disabled = trancada;
    });
    const f = FASES_CASTELO[selecionada - 1];
    const total = montarCastelo(selecionada).segredos, achados = segredosDa(selecionada);
    const nSecretas = NUM_FASES_TOTAL - NUM_FASES_CASTELO;
    const assinatura = `${selecionada}|${faseMax}|${[...feitas]}|${achados}|${podeEscolher()}|${[...achadas]}|${atlasPronto}`;
    if (detalhe.dataset.v !== assinatura) {
      detalhe.dataset.v = assinatura;
      const bestiario = (['w', 'j', 'e', 'f', 't'] as TipoMonstro[]).flatMap(t => f.monstros[t] ?? []);
      detalhe.replaceChildren(
        h('div', { class: 'd-nome' }, f.secreta ? `${f.icone} Fase secreta: ${f.nome}` : `${f.icone} Fase ${selecionada}: ${f.nome}`),
        f.secreta ? h('div', { class: 'd-sub' }, `🌀 ${f.secreta.dica}. Sem chefão: achem o portal de saída!`)
          : h('div', { class: 'd-chefe' }, spriteDom(f.chefe.sprite, f.chefe.sprite === 'angel' ? 2.2 : 1.3, f.chefe.tint),
            h('div', {}, h('div', { class: 'd-linha' }, `👑 ${f.chefe.nome}`), h('div', { class: 'd-sub' }, f.chefe.descricao))),
        h('div', { class: 'd-sub' }, 'Monstros desta fase:'),
        h('div', { class: 'd-bestiario' }, ...bestiario.map(m => h('span', { class: 'bicho', title: m.nome }, spriteDom(m.sprite, 1.4, m.tint), h('small', {}, m.nome)))),
        h('div', { class: 'd-linha' }, `💎 Baús secretos: ${achados}/${total}`),
        achados < total && feitas.has(selecionada) ? h('div', { class: 'd-sub' }, 'Algum baú ficou para trás? Voltem com as habilidades novas!') : '',
        h('div', { class: 'd-sub' }, `🌀 Fases secretas achadas: ${achadas.size}/${nSecretas}${achadas.size < nSecretas ? ' — explorem bem: há paredes que não são o que parecem…' : ''}`),
        podeEscolher()
          ? h('button', { class: 'botao verde', onclick: () => jogar(selecionada) }, feitas.has(selecionada) ? '🔁 Jogar de novo' : '▶ Jogar esta fase')
          : h('div', { class: 'd-sub' }, '📺 O telão escolhe a próxima fase'),
      );
    }
    dica.textContent = ehTelao ? 'Escolha a fase. Os heróis podem gastar as moedas na loja pelo celular.' : 'Gaste suas moedas na loja enquanto o time escolhe a fase.';

    if (ehTelao) {
      const jogadores: any[] = [];
      st.players.forEach((j: any) => jogadores.push(j));
      const habs = new Set(String(st.habilidades || '').split(',').filter(Boolean));
      const ass = jogadores.map(j => `${j.id}:${j.moedas}:${j.vidaMax}:${j.coroa}`).join('|') + `${st.vidasTime}|${st.habilidades}|${faseMax}|${st.concluidas}`;
      if (rodape.dataset.v !== ass) {
        rodape.dataset.v = ass;
        const fimFeito = feitas.has(NUM_FASES_CASTELO);
        // controles do telão: ligar/desligar habilidades e liberar fases no meio da aventura
        const chipsHab = (Object.keys(HABILIDADES) as Habilidade[]).map(k => h('button', {
          class: `chip ${habs.has(k) ? 'on' : ''}`, title: habs.has(k) ? 'Clique para desligar' : 'Clique para liberar',
          onclick: () => {
            const nova = new Set(habs);
            if (nova.has(k)) nova.delete(k); else nova.add(k);
            room.send('admin', { acao: 'castelo', habilidades: [...nova] });
          },
        }, `${HABILIDADES[k].icone} ${HABILIDADES[k].nome}`));
        const chipsFase = normais.map((f, i) => h('button', {
          class: `chip ${i + 1 <= faseMax ? 'on' : ''}`, title: 'Liberar até esta fase',
          onclick: () => room.send('admin', { acao: 'castelo', faseMax: i + 1 }),
        }, `${f.icone} ${i + 1}`));
        rodape.replaceChildren(
          h('div', { class: 'd-nome' }, '🎛️ Telão'),
          h('div', { class: 'd-sub' }, 'Habilidades do time (clique para ligar/desligar):'),
          h('div', { class: 'mapa-ctrl' }, ...chipsHab),
          h('div', { class: 'd-sub' }, 'Fases liberadas no mapa:'),
          h('div', { class: 'mapa-ctrl' }, ...chipsFase),
          h('button', {
            class: `botao peq ${fimFeito ? 'verde' : 'vermelho'}`,
            onclick: () => confirm(fimFeito ? 'Terminar a aventura e mostrar o pódio?' : 'Encerrar a aventura e voltar para a sala?') && room.send('admin', { acao: 'podio' }),
          }, fimFeito ? '🏆 Terminar aventura (pódio)' : '⏹ Encerrar aventura'),
          h('div', { class: 'd-linha' }, `💖 Vidas do time: ${st.vidasTime}`),
          ...jogadores.map(j => h('div', { class: 'mapa-jog' },
            retrato(CLASSES[j.classe as ClassId]?.sprite ?? 'wizzard_m', 1.4),
            h('span', {}, `${j.coroa ? '👑 ' : ''}${j.nome}`), h('b', {}, `🪙 ${j.moedas}`), h('span', {}, `❤️ ${j.vidaMax}`))),
        );
      }
      return;
    }
    const me = st.players.get(room.sessionId);
    if (!me) return;
    const assMe = `${me.moedas}|${me.vidaMax}|${me.superCarga}|${me.coroa}|${st.vidasTime}`;
    if (minhas.dataset.v === assMe) return;
    minhas.dataset.v = assMe;
    minhas.replaceChildren(h('span', {}, `🪙 ${me.moedas}`), h('span', {}, `❤️ ${me.vidaMax}`), h('span', {}, `💖 ${st.vidasTime}`), h('span', {}, `⚡ ${Math.floor(me.superCarga)}/3`));
    loja.replaceChildren(h('div', { class: 'd-nome' }, '🛒 Loja'),
      ...(Object.keys(LOJA_CASTELO) as ItemLoja[]).map(k => {
        const it = LOJA_CASTELO[k];
        const ja = (k === 'coroa' && me.coroa) || (k === 'ultimate' && me.superCarga >= 3);
        return h('div', { class: 'loja-item' },
          h('span', { class: 'ic' }, it.icone),
          h('div', { class: 'tx' }, h('b', {}, it.nome), h('small', {}, it.descricao)),
          h('button', { class: 'botao peq', disabled: ja || me.moedas < it.preco, onclick: () => room.send('plat', { t: 'comprar', item: k }) }, ja ? '✔' : `🪙 ${it.preco}`));
      }));
  }

  return atualizar;
}
