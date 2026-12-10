import type { Room } from 'colyseus.js';
import { CLASSES, MIN_JOGADORES, NUM_FASES, TEMAS, TEMA_ARENA, type ClassId } from '@rpg/shared';
import { fmtTempo, h } from './dom';

export function telaoLobby(raiz: HTMLElement, room: Room) {
  const lista = h('div', { class: 'lista-telao' });
  const contador = h('div', { class: 'secao', style: 'text-align:left;font-size:22px' });
  const iniciar = h('button', { class: 'botao verde', style: 'font-size:28px;padding:18px 40px', onclick: () => room.send('admin', { acao: 'iniciar' }) }, '▶ Começar partida');
  const url = h('div', { class: 'url' }, '…');
  fetch('/api/info').then(r => r.json()).then(j => {
    url.textContent = j.url.replace(/^https?:\/\//, '');
    if (j.online) document.getElementById('dica-rede')!.textContent = '🌐 Jogo online: funciona em qualquer rede com internet';
  }).catch(() => {});

  raiz.append(h('div', { class: 'tela' },
    h('h1', { class: 'titulo' }, '🏰 Heróis do Saber'),
    h('p', { class: 'subtitulo' }, 'Aponte a câmera do celular para o QR code, ou digite o endereço no navegador'),
    h('div', { class: 'telao-lobby' },
      h('div', {},
        h('div', { class: 'qr' }, h('img', { src: '/api/qr.svg', alt: 'QR code para entrar no jogo' })),
        url,
        h('div', { class: 'dica', id: 'dica-rede' }, 'Todos precisam estar no mesmo Wi-Fi'),
      ),
      h('div', {},
        contador,
        lista,
        h('div', { class: 'linha', style: 'margin-top:20px;justify-content:flex-start' }, iniciar),
        h('div', { class: 'dica', style: 'text-align:left' }, `Mínimo de ${MIN_JOGADORES} jogadores. 5 fases de exploração → loja → arena final.`),
      ),
    ),
  ));

  return () => {
    const jogadores: any[] = [];
    room.state.players.forEach((j: any) => jogadores.push(j));
    contador.textContent = `Jogadores: ${jogadores.length}/12`;
    iniciar.disabled = jogadores.length < MIN_JOGADORES;
    const assinatura = jogadores.map(j => j.id + j.nome + j.classe + j.cor + j.nivel + j.conectado).join('|');
    if (lista.dataset.v === assinatura) return;
    lista.dataset.v = assinatura;
    lista.replaceChildren(...jogadores.map(j => h('div', { class: 'jog-telao', style: `border-color:${j.cor};${j.conectado ? '' : 'opacity:.5'}` },
      h('span', { class: 'ic' }, CLASSES[j.classe as ClassId]?.icone ?? ''),
      h('div', { class: 'n' }, j.nome, h('div', { style: 'font-size:12px;opacity:.7;font-weight:400' }, `${CLASSES[j.classe as ClassId]?.nome} · ${{ facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' }[j.nivel as string]}`)),
      h('button', { title: 'Remover', onclick: () => confirm(`Remover ${j.nome}?`) && room.send('admin', { acao: 'expulsar', alvo: j.id }) }, '✕'),
    )));
  };
}

export function telaoJogo(raiz: HTMLElement, room: Room) {
  const etapa = h('div', { style: 'font-weight:900;font-size:20px' });
  const tempo = h('div', { style: 'font-size:40px;font-weight:900' });
  const corpo = h('tbody');
  const pausar = h('button', { class: 'botao sec peq', onclick: () => room.send('admin', { acao: 'pausar' }) }, '⏸️ Pausar');
  const encerrar = h('button', { class: 'botao vermelho peq', onclick: () => confirm('Encerrar a partida e voltar para a sala?') && room.send('admin', { acao: 'encerrar' }) }, '⏹ Encerrar');
  const pausado = h('div', { class: 'pausado oculto' }, '⏸️ PAUSADO');
  raiz.append(pausado, h('div', { class: 'lateral' },
    h('div', { class: 'painel', style: 'text-align:center' }, etapa, tempo),
    h('div', { class: 'painel ranking' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Herói'), h('th', {}, '🧠'), h('th', {}, '⚔️'), h('th', {}, '⚡'), h('th', {}, '❤️'))),
      corpo)),
    h('div', { class: 'linha' }, pausar, encerrar),
  ));

  return () => {
    const st = room.state;
    if (st.etapa === 'fase') etapa.textContent = `Fase ${st.fase}/${NUM_FASES} · ${TEMAS[st.tema]?.nome ?? ''}`;
    else if (st.etapa === 'loja') etapa.textContent = '🛒 Loja — preparem-se!';
    else if (st.etapa === 'arena') etapa.textContent = `⚔️ ${TEMA_ARENA.nome}`;
    tempo.textContent = st.etapa === 'arena' && st.tempo <= 0 ? '🔥 Zona fechando' : fmtTempo(st.tempo);
    pausado.classList.toggle('oculto', !st.pausado);
    pausar.textContent = st.pausado ? '▶ Continuar' : '⏸️ Pausar';
    const jogadores: any[] = [];
    st.players.forEach((j: any) => jogadores.push(j));
    jogadores.sort((a, b) => Number(b.vivo) - Number(a.vivo) || b.acertos - a.acertos || b.monstros - a.monstros);
    corpo.replaceChildren(...jogadores.map(j => h('tr', { class: j.fantasma ? 'morto' : '' },
      h('td', {}, h('span', { style: `color:${j.cor}` }, '●'), ' ', CLASSES[j.classe as ClassId]?.icone ?? '', ' ', j.fantasma ? '👻 ' : '', j.nome, j.conectado ? '' : ' 📵'),
      h('td', {}, String(j.acertos)),
      h('td', {}, String(j.monstros)),
      h('td', {}, '⚡'.repeat(j.superCarga) || '·'),
      h('td', {}, h('div', { class: 'mini-vida' }, h('i', { style: `width:${Math.max(0, (j.vida / Math.max(1, j.vidaMax)) * 100)}%` }))),
    )));
  };
}
