import type { Room } from 'colyseus.js';
import { CLASSES, CLASSE_CASTELO, CLASS_IDS, CORES_JOGADOR, NIVEIS, NOME_NIVEL, type ClassId, type Nivel } from '@rpg/shared';
import { entrar, ehApp, hostPadrao, mensagemErro, procurarNaRede } from '../net';
import { h, retrato } from './dom';
import { abrirMenuComandos } from './comandos';

const LS_NOME = 'rpg.nome';
const lerNome = () => { try { return localStorage.getItem(LS_NOME) ?? ''; } catch { return ''; } };

/** Tela inicial: apelido (+ servidor no APK). Resolve com a sala conectada. */
export function telaInicio(raiz: HTMLElement, aoEntrar: (room: Room) => void) {
  const nome = h('input', { class: 'campo', maxlength: 12, placeholder: 'Seu apelido', value: lerNome(), autocomplete: 'off' });
  const servidor = h('input', { class: 'campo', placeholder: 'Ex.: 192.168.0.10 ou link do telão', value: hostPadrao(), inputmode: 'url', autocomplete: 'off', style: 'font-size:18px' });
  const erro = h('div', { class: 'erro oculto' });
  const botao = h('button', { class: 'botao', onclick: () => ir() }, '▶ Entrar');
  let procurando: AbortController | null = null;
  const btnProcurar = h('button', { class: 'botao sec peq', onclick: () => procurar() }, '🔎 Procurar jogo na rede');
  const statusBusca = h('div', { class: 'dica' });

  const mostrarErro = (m: string) => { erro.textContent = m; erro.classList.remove('oculto'); };

  async function procurar() {
    if (procurando) { procurando.abort(); return; }
    procurando = new AbortController();
    btnProcurar.textContent = '✋ Parar busca';
    const achado = await procurarNaRede((f, t) => { statusBusca.textContent = `Procurando… ${Math.round((f / t) * 100)}%`; }, procurando.signal);
    procurando = null;
    btnProcurar.textContent = '🔎 Procurar jogo na rede';
    if (achado) { servidor.value = achado; statusBusca.textContent = `Jogo encontrado em ${achado}! ✅`; }
    else statusBusca.textContent = 'Não encontrei. Digite o endereço que aparece no telão.';
  }

  async function ir() {
    erro.classList.add('oculto');
    const apelido = nome.value.trim();
    if (!apelido) { nome.focus(); return mostrarErro('Digite seu apelido para jogar!'); }
    const host = ehApp() ? servidor.value.trim() : hostPadrao();
    if (!host) return mostrarErro('Digite o endereço do jogo que aparece no telão.');
    try { localStorage.setItem(LS_NOME, apelido); } catch { /* ok */ }
    botao.disabled = true;
    botao.textContent = 'Entrando…';
    try {
      aoEntrar(await entrar(host, { nome: apelido, classe: 'mago' }));
    } catch (e) {
      mostrarErro(mensagemErro(e));
    } finally {
      botao.disabled = false;
      botao.textContent = '▶ Entrar';
    }
  }
  nome.addEventListener('keydown', e => { if (e.key === 'Enter') ir(); });

  raiz.append(h('div', { class: 'tela' },
    h('div', { class: 'retratos' }, ...CLASS_IDS.map(id => retrato(CLASSES[id].sprite, 3))),
    h('h1', { class: 'titulo' }, 'Heróis do Saber'),
    h('p', { class: 'subtitulo' }, 'Explore, responda, fique forte e vença a arena!'),
    h('div', { class: 'cartao', style: 'display:flex;flex-direction:column;gap:12px;align-items:center' },
      nome,
      ehApp() ? [h('div', { style: 'width:100%' }, h('div', { class: 'dica', style: 'margin:0 0 4px' }, 'Endereço do jogo (aparece no telão):'), servidor), btnProcurar, statusBusca] : null,
      botao,
      erro,
    ),
  ));
}

/** Lobby: escolha de classe, cor e nível; lista de jogadores. */
export function telaLobby(raiz: HTMLElement, room: Room) {
  const eu = () => room.state.players.get(room.sessionId);
  const classesBox = h('div', { class: 'classes' });
  const coresBox = h('div', { class: 'cores' });
  const niveisBox = h('div', { class: 'niveis' });
  const lista = h('div', { class: 'jogadores' });
  const contador = h('div', { class: 'secao' });
  const modoTexto = h('div', { class: 'aguarde' });
  const btnCastelo = h('button', { class: 'botao verde', onclick: () => room.send('iniciarCastelo') }, '▶ Começar aventura');
  const modoBox = h('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:8px' }, modoTexto, btnCastelo);

  for (const id of CLASS_IDS) {
    const c = CLASSES[id];
    classesBox.append(h('button', { class: 'classe', 'data-id': id, onclick: () => room.send('perfil', { classe: id }) },
      h('div', { class: 'ic' }, retrato(c.sprite, 2.6)),
      h('div', { class: 'nm' }, c.nome),
      h('div', { class: 'ds' }, c.descricao),
      h('div', { class: 'pw' }, ...c.poderes.map((p, i) => h('span', {}, `${p.icone} ${p.nome}${i === 2 ? ' (Super)' : ''}`))),
      h('div', { class: 'pw-castelo' },
        h('b', {}, CLASSE_CASTELO[id].papel),
        h('span', {}, (b => b.tipo === 'tiro' ? `${b.icone} ${b.nome} (de longe)` : '⚔️ Espada (de perto)')(CLASSE_CASTELO[id].basico)),
        h('span', {}, `${CLASSE_CASTELO[id].magia.icone} ${CLASSE_CASTELO[id].magia.nome}`),
        h('span', {}, `${CLASSE_CASTELO[id].especial.icone} ${CLASSE_CASTELO[id].especial.nome}: ${CLASSE_CASTELO[id].especial.descricao}`),
        h('span', {}, `🌟 ${CLASSE_CASTELO[id].ultimate.nome}`),
        h('span', {}, '❤️'.repeat(CLASSE_CASTELO[id].coracoes))),
    ));
  }
  for (const cor of CORES_JOGADOR) coresBox.append(h('button', { class: 'cor', 'data-id': cor, style: `background:${cor}`, onclick: () => room.send('perfil', { cor }) }));
  for (const n of NIVEIS) niveisBox.append(h('button', { class: 'nivel', 'data-id': n, onclick: () => room.send('perfil', { nivel: n }) }, NOME_NIVEL[n as Nivel]));

  raiz.append(h('div', { class: 'tela' },
    h('h1', { class: 'titulo', style: 'font-size:34px' }, 'Escolha seu herói'),
    classesBox,
    h('div', { class: 'secao' }, 'Sua cor'), coresBox,
    h('div', { class: 'secao' }, 'Nível das perguntas'), niveisBox,
    matchMedia('(pointer: coarse)').matches ? null : h('button', { class: 'botao sec peq', style: 'margin-top:12px', onclick: () => abrirMenuComandos(room.state.modo === 'castelo' ? 'castelo' : 'arena') }, '⌨️ Comandos do teclado e mouse'),
    contador, lista,
    modoBox,
  ));

  return () => {
    const p = eu();
    if (!p) return;
    const marcar = (box: HTMLElement, valor: string) => box.querySelectorAll<HTMLElement>('[data-id]').forEach(b => b.classList.toggle('sel', b.dataset.id === valor));
    marcar(classesBox, p.classe);
    marcar(coresBox, p.cor);
    marcar(niveisBox, p.nivel);
    const jogadores: any[] = [];
    room.state.players.forEach((j: any) => jogadores.push(j));
    contador.textContent = `Jogadores na sala: ${jogadores.length}/12`;
    const castelo = room.state.modo === 'castelo';
    classesBox.classList.toggle('modo-castelo', castelo);
    modoTexto.textContent = castelo
      ? '🏰 Modo Castelo: aventura de plataforma. Dá para jogar sozinho ou com amigos!'
      : '⏳ Modo Arena · Esperando o adulto começar a partida no telão…';
    btnCastelo.classList.toggle('oculto', !castelo);
    const assinatura = jogadores.map(j => j.id + j.nome + j.classe + j.cor).join('|');
    if (lista.dataset.v !== assinatura) {
      lista.dataset.v = assinatura;
      lista.replaceChildren(...jogadores.map(j => h('span', { class: 'chip' },
        h('span', { class: 'bola', style: `background:${j.cor}` }), retrato(CLASSES[j.classe as ClassId]?.sprite ?? 'wizzard_m', 1), ' ', j.nome, j.id === room.sessionId ? ' (você)' : '')));
    }
  };
}

export function telaPodio(raiz: HTMLElement, room: Room, ehTelao = false) {
  let dados: any = {};
  try { dados = JSON.parse(room.state.podio || '{}'); } catch { /* ok */ }
  const premio = (ic: string, t: string, p: any, sufixo: string) =>
    p ? h('div', { class: 'premio' }, h('div', { class: 'ic' }, ic), h('div', { class: 't' }, t), h('div', { class: 'n' }, p.nome), h('div', { class: 't' }, `${p.valor} ${sufixo}`)) : null;
  const castelo = dados.modo === 'castelo';
  const camp = dados.campeao;
  const botao = ehTelao
    ? h('button', { class: 'botao verde', onclick: () => room.send('admin', { acao: 'menu' }) }, '🏠 Voltar à sala agora')
    : h('button', { class: 'botao verde', onclick: () => room.send('voltarMenu') }, '🏠 Voltar ao menu');
  const espera = h('div', { class: 'dica', style: 'margin-top:8px' });
  if (castelo) {
    const lista: any[] = dados.jogadores ?? [];
    raiz.append(h('div', { class: 'tela podio', style: 'justify-content:center' },
      h('div', { class: 'trofeu' }, dados.resultado === 'derrota' ? '💀' : '🏰'),
      h('div', { class: 'campeao' }, dados.resultado === 'derrota' ? 'Fim de jogo' : 'Aventura completa!'),
      h('div', { style: 'font-size:18px;font-weight:700' }, dados.resultado === 'derrota'
        ? `As vidas do time acabaram na fase ${dados.fase}: ${dados.faseNome}. Tentem de novo!`
        : `${dados.fases ?? 1} fases: Castelo do Saber, Minas de Cristal e Torre das Nuvens`),
      h('div', { style: 'font-size:20px;font-weight:800' }, `Tempo da aventura: ${Math.floor((dados.tempo ?? 0) / 60)}min ${(dados.tempo ?? 0) % 60}s`),
      h('div', { class: 'premios' }, ...lista.map((j, i) => h('div', { class: 'premio' },
        retrato(CLASSES[j.classe as ClassId]?.sprite ?? 'wizzard_m', 2),
        h('div', { class: 'n' }, `${i === 0 ? '🥇 ' : ''}${j.nome}`),
        h('div', { class: 't' }, `🪙 ${j.moedas} · 🧠 ${j.acertos} · ⚔️ ${j.monstros}`)))),
      h('div', { class: 'linha', style: 'margin-top:18px' }, botao),
      espera,
    ));
  } else   raiz.append(h('div', { class: 'tela podio', style: 'justify-content:center' },
    h('div', { class: 'trofeu' }, '🏆'),
    h('div', { style: 'font-size:22px;font-weight:800' }, 'Campeão da Arena'),
    camp ? retrato(CLASSES[camp.classe as ClassId]?.sprite ?? 'wizzard_m', 4) : null,
    h('div', { class: 'campeao' }, camp ? camp.nome : '—'),
    camp?.id === room.sessionId ? h('div', { style: 'font-size:26px;margin-top:6px' }, '🎉 É VOCÊ! PARABÉNS! 🎉') : null,
    h('div', { class: 'premios' },
      premio('🧠', 'Mais acertos', dados.acertos, 'respostas certas'),
      premio('⚔️', 'Caçador de monstros', dados.monstros, 'monstros'),
      premio('💎', 'Colecionador', dados.colecao, 'pontos de itens'),
    ),
    h('div', { class: 'linha', style: 'margin-top:18px' }, botao),
    espera,
  ));
  return () => {
    const jogadores: any[] = [];
    room.state.players.forEach((j: any) => { if (j.conectado) jogadores.push(j); });
    const prontos = jogadores.filter(j => j.pronto).length;
    const eu = room.state.players.get(room.sessionId);
    if (!ehTelao && eu?.pronto) { botao.disabled = true; botao.textContent = '✓ Esperando os outros…'; }
    espera.textContent = `${prontos}/${jogadores.length} prontos · voltando para a sala em ${room.state.tempo}s`;
  };
}
