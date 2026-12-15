import type { Room } from 'colyseus.js';
import { CLASSES, COR_RARIDADE, HABILIDADES, NUM_FASES_CASTELO, MIN_JOGADORES, NOME_RARIDADE, NUM_HABILIDADES, TEMAS, TEMA_ARENA, type ClassId, type ConfigPartida } from '@rpg/shared';
import { fmtTempo, h, retrato } from './dom';

const fmtSeg = (s: number) => (s % 60 ? `${Math.floor(s / 60) ? `${Math.floor(s / 60)}min` : ''}${s % 60}s` : `${s / 60}min`);

/** Painel com as opções da partida (fases, tempos e itens). */
function painelConfig(room: Room) {
  const enviar = (c: Partial<ConfigPartida>) => room.send('admin', { acao: 'config', config: c });
  const opcoes = (valores: number[], rotulo: (v: number) => string, chave: keyof ConfigPartida) => {
    const sel = h('select', { class: 'campo-sel', onchange: () => enviar({ [chave]: Number(sel.value) }) },
      ...valores.map(v => h('option', { value: String(v) }, rotulo(v))));
    return sel;
  };
  const modo = h('select', { class: 'campo-sel', onchange: () => enviar({ modo: modo.value as ConfigPartida['modo'] }) },
    h('option', { value: 'arena' }, '⚔️ Arena: fases + batalha final (2 a 12 jogadores)'),
    h('option', { value: 'castelo' }, '🏰 Castelo: aventura de plataforma (sozinho ou em grupo)'));
  const fases = opcoes([1, 2, 3, 4, 5], v => `${v} ${v === 1 ? 'fase' : 'fases'}`, 'fases');
  const tempoFase = opcoes([45, 60, 75, 90, 100, 120, 150, 180, 240], fmtSeg, 'tempoFase');
  const tempoChefe = opcoes([30, 45, 60, 75, 90, 120], fmtSeg, 'tempoChefe');
  const drop = opcoes([0, 0.5, 1, 1.6, 2.5], v => ({ 0: 'Nenhum', 0.5: 'Poucos', 1: 'Normal', 1.6: 'Muitos', 2.5: 'Muitíssimos' } as Record<number, string>)[v], 'chanceDrop');
  const rars = (['comum', 'raro', 'epico', 'lendario'] as const);
  const pesos = rars.map(() => h('input', { class: 'campo-num', type: 'number', min: 0, max: 100, step: 1 }));
  const enviarPesos = () => enviar({ raridade: pesos.map(p => Number(p.value) || 0) as ConfigPartida['raridade'] });
  pesos.forEach(p => p.addEventListener('change', enviarPesos));
  const preset = (nome: string, v: ConfigPartida['raridade']) =>
    h('button', { class: 'botao sec peq', onclick: () => enviar({ raridade: v }) }, nome);
  const duracao = h('div', { class: 'dica', style: 'text-align:left;margin:6px 0 0' });
  // modo Castelo: habilidades e fases já liberadas desde o começo
  const habIds = Object.keys(HABILIDADES);
  const habChecks = habIds.map(k => h('input', { type: 'checkbox' }) as HTMLInputElement);
  const enviarHabs = () => enviar({ habilidadesIniciais: habIds.filter((_, i) => habChecks[i].checked) });
  habChecks.forEach(c => c.addEventListener('change', enviarHabs));
  const fasesLib = opcoes(Array.from({ length: NUM_FASES_CASTELO }, (_, i) => i + 1), v => v === 1 ? 'Só a 1ª (normal)' : v === NUM_FASES_CASTELO ? 'Todas' : `Da 1ª até a ${v}ª`, 'fasesLiberadas');
  const el = h('div', { class: 'painel config' },
    h('div', { class: 'cfg-titulo' }, '⚙️ Opções da partida'),
    h('label', { class: 'cfg-modo' }, 'Modo de jogo', modo),
    h('label', { class: 'so-arena' }, 'Fases', fases), h('label', { class: 'so-arena' }, 'Tempo de cada fase', tempoFase), h('label', { class: 'so-arena' }, 'Tempo do chefão', tempoChefe),
    h('label', { class: 'so-arena' }, 'Itens dos monstros', drop),
    h('div', { class: 'cfg-sub so-arena' }, 'Raridade dos itens na 1ª fase (as fases seguintes ficam mais generosas)'),
    h('div', { class: 'cfg-rars so-arena' }, ...rars.map((r, i) => h('label', { style: `color:${COR_RARIDADE[r]}` }, NOME_RARIDADE[r], pesos[i]))),
    h('div', { class: 'linha so-arena', style: 'justify-content:flex-start;gap:6px;margin-top:6px' },
      preset('Padrão', [60, 28, 10, 2]), preset('Generosa', [30, 35, 25, 10]), preset('Difícil', [78, 18, 3, 1]), preset('Só lendários', [0, 0, 0, 100])),
    h('div', { class: 'cfg-sub so-castelo' }, 'Habilidades que o time já tem desde o começo (as outras são liberadas nos altares)'),
    h('div', { class: 'cfg-habs so-castelo' }, ...habIds.map((k, i) => h('label', { class: 'cfg-hab' }, habChecks[i], `${HABILIDADES[k as keyof typeof HABILIDADES].icone} ${HABILIDADES[k as keyof typeof HABILIDADES].nome}`))),
    h('label', { class: 'so-castelo' }, 'Fases liberadas no mapa', fasesLib),
    h('div', { class: 'cfg-sub so-castelo' }, 'Dica: ao liberar uma fase, libere também as habilidades das fases anteriores (a fase 2 pede Pulo Duplo, a 3 pede Dash…).'),
    duracao,
  );
  const atualizar = () => {
    let c: ConfigPartida;
    try { c = JSON.parse(room.state.config || '{}'); } catch { return; }
    if (!c.fases) return;
    const sync = (el: HTMLSelectElement | HTMLInputElement, v: number) => { if (document.activeElement !== el) el.value = String(v); };
    sync(modo, c.modo as unknown as number);
    el.classList.toggle('modo-castelo', c.modo === 'castelo');
    sync(fases, c.fases); sync(tempoFase, c.tempoFase); sync(tempoChefe, c.tempoChefe); sync(drop, c.chanceDrop);
    sync(fasesLib, c.fasesLiberadas ?? 1);
    habChecks.forEach((ch, i) => { ch.checked = (c.habilidadesIniciais ?? []).includes(habIds[i]); });
    pesos.forEach((p, i) => sync(p, c.raridade[i]));
    const total = c.raridade.reduce((a, b) => a + b, 0) || 1;
    const min = Math.round((c.fases * (c.tempoFase + c.tempoChefe * 0.6) + 30 + 150) / 60);
    if (c.modo === 'castelo') { duracao.textContent = '🏰 Aventura de plataforma em 4 fases: libere Pulo Duplo, Dash, Escalar Parede e Pisão nos altares, volte às fases antigas atrás dos baús secretos 💎 e derrote o Lorde das Sombras. Entre as fases, o telão escolhe no mapa. Os jogadores também podem começar pelo celular.'; return; }
    duracao.textContent = `⏱️ Partida de uns ${min} minutos · chance na 1ª fase: ${c.raridade.map((v, i) => `${NOME_RARIDADE[rars[i]]} ${Math.round((v / total) * 100)}%`).join(' · ')}`;
  };
  return { el, atualizar };
}

export function telaoLobby(raiz: HTMLElement, room: Room) {
  const config = painelConfig(room);
  const lista = h('div', { class: 'lista-telao' });
  const contador = h('div', { class: 'secao', style: 'text-align:left;font-size:22px' });
  const iniciar = h('button', { class: 'botao verde', style: 'font-size:28px;padding:18px 40px', onclick: () => room.send('admin', { acao: 'iniciar' }) }, '▶ Começar partida');
  const url = h('div', { class: 'url' }, '…');
  // Arena sem ninguém por perto: bots controlados pelo servidor
  const bots = h('div', { class: 'linha bots-telao', style: 'margin-top:12px;justify-content:flex-start;gap:8px;flex-wrap:wrap' },
    h('button', { class: 'botao sec peq', onclick: () => room.send('admin', { acao: 'bots', qtd: 1 }) }, '🤖 + 1 bot'),
    h('button', { class: 'botao sec peq', onclick: () => room.send('admin', { acao: 'bots', qtd: 12 }) }, '🤖 Completar até 12'),
    h('button', { class: 'botao sec peq', onclick: () => room.send('admin', { acao: 'bots', qtd: 0 }) }, '🧹 Tirar os bots'));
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
        bots,
        h('div', { class: 'linha', style: 'margin-top:20px;justify-content:flex-start' }, iniciar),
        h('div', { class: 'dica', style: 'text-align:left' }, `Mínimo de ${MIN_JOGADORES} jogadores. Fases de exploração (cada uma termina com um chefão) → loja → arena final.`),
        config.el,
      ),
    ),
  ));

  return () => {
    config.atualizar();
    const jogadores: any[] = [];
    room.state.players.forEach((j: any) => jogadores.push(j));
    const nBots = jogadores.filter(j => j.bot).length;
    contador.textContent = `Jogadores: ${jogadores.length}/12${nBots ? ` (🤖 ${nBots} bots)` : ''}`;
    bots.classList.toggle('oculto', room.state.modo === 'castelo');
    iniciar.disabled = jogadores.length < (room.state.modo === 'castelo' ? 1 : MIN_JOGADORES);
    const assinatura = jogadores.map(j => j.id + j.nome + j.classe + j.cor + j.nivel + j.conectado + j.bot).join('|');
    if (lista.dataset.v === assinatura) return;
    lista.dataset.v = assinatura;
    lista.replaceChildren(...jogadores.map(j => h('div', { class: 'jog-telao', style: `border-color:${j.cor};${j.conectado ? '' : 'opacity:.5'}` },
      h('span', { class: 'ic' }, retrato(CLASSES[j.classe as ClassId]?.sprite ?? 'wizzard_m', 1.6)),
      h('div', { class: 'n' }, `${j.bot ? '🤖 ' : ''}${j.nome}`, h('div', { style: 'font-size:12px;opacity:.7;font-weight:400' }, `${CLASSES[j.classe as ClassId]?.nome} · ${{ facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' }[j.nivel as string]}`)),
      h('button', { title: 'Remover', onclick: () => (j.bot || confirm(`Remover ${j.nome}?`)) && room.send('admin', { acao: 'expulsar', alvo: j.id }) }, '✕'),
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
  // modo Castelo: o telão pode largar a fase e voltar para o mapa (para rejogar outra fase)
  const mapa = h('button', { class: 'botao sec peq oculto', onclick: () => confirm('Voltar para o mapa das fases? (o time não perde nada)') && room.send('admin', { acao: 'mapa' }) }, '🗺️ Mapa');
  raiz.append(pausado, h('div', { class: 'lateral' },
    h('div', { class: 'painel', style: 'text-align:center' }, etapa, tempo),
    h('div', { class: 'painel ranking' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Herói'), h('th', {}, '🧠'), h('th', {}, '⚔️'), h('th', {}, '⚡'), h('th', {}, '❤️'))),
      corpo)),
    h('div', { class: 'linha' }, mapa, pausar, encerrar),
  ));

  return () => {
    const st = room.state;
    const chefe = st.chefe ? st.monsters.get(st.chefe) : null;
    mapa.classList.toggle('oculto', st.etapa !== 'castelo');
    if (st.etapa === 'castelo') etapa.textContent = `🏰 Fase ${st.fase}/${st.numFases} · ${String(st.habilidades || '').split(',').filter(Boolean).length}/${NUM_HABILIDADES} habilidades`;
    else if (st.etapa === 'fase' && st.emChefe) etapa.textContent = chefe
      ? `👑 ${st.chefeNome} · ${Math.round((chefe.vida / Math.max(1, chefe.vidaMax)) * 100)}% de vida`
      : `Fase ${st.fase}/${st.numFases} · 👑 Chefão`;
    else if (st.etapa === 'fase') etapa.textContent = `Fase ${st.fase}/${st.numFases} · ${TEMAS[st.tema]?.nome ?? ''}`;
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
      h('td', {}, '⚡'.repeat(Math.floor(j.superCarga)) || '·'),
      h('td', {}, h('div', { class: 'mini-vida' }, h('i', { style: `width:${Math.max(0, (j.vida / Math.max(1, j.vidaMax)) * 100)}%` }))),
    )));
  };
}
