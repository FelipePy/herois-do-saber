import type { Room } from 'colyseus.js';
import { CLASSES, CLASS_IDS, CORES_JOGADOR, NIVEIS, NOME_NIVEL, type ClassId, type Nivel } from '@rpg/shared';
import { entrar, ehApp, hostPadrao, mensagemErro, procurarNaRede } from '../net';
import { h } from './dom';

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
    h('div', { style: 'font-size:64px;margin-top:8px' }, '🧙🛡️🏹🌿🥷❄️'),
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

  for (const id of CLASS_IDS) {
    const c = CLASSES[id];
    classesBox.append(h('button', { class: 'classe', 'data-id': id, onclick: () => room.send('perfil', { classe: id }) },
      h('div', { class: 'ic' }, c.icone),
      h('div', { class: 'nm' }, c.nome),
      h('div', { class: 'ds' }, c.descricao),
      h('div', { class: 'pw' }, ...c.poderes.map((p, i) => h('span', {}, `${p.icone} ${p.nome}${i === 2 ? ' (Super)' : ''}`))),
    ));
  }
  for (const cor of CORES_JOGADOR) coresBox.append(h('button', { class: 'cor', 'data-id': cor, style: `background:${cor}`, onclick: () => room.send('perfil', { cor }) }));
  for (const n of NIVEIS) niveisBox.append(h('button', { class: 'nivel', 'data-id': n, onclick: () => room.send('perfil', { nivel: n }) }, NOME_NIVEL[n as Nivel]));

  raiz.append(h('div', { class: 'tela' },
    h('h1', { class: 'titulo', style: 'font-size:34px' }, 'Escolha seu herói'),
    classesBox,
    h('div', { class: 'secao' }, 'Sua cor'), coresBox,
    h('div', { class: 'secao' }, 'Nível das perguntas'), niveisBox,
    contador, lista,
    h('div', { class: 'aguarde' }, '⏳ Esperando o adulto começar a partida no telão…'),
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
    const assinatura = jogadores.map(j => j.id + j.nome + j.classe + j.cor).join('|');
    if (lista.dataset.v !== assinatura) {
      lista.dataset.v = assinatura;
      lista.replaceChildren(...jogadores.map(j => h('span', { class: 'chip' },
        h('span', { class: 'bola', style: `background:${j.cor}` }), CLASSES[j.classe as ClassId]?.icone ?? '', ' ', j.nome, j.id === room.sessionId ? ' (você)' : '')));
    }
  };
}

export function telaPodio(raiz: HTMLElement, room: Room) {
  let dados: any = {};
  try { dados = JSON.parse(room.state.podio || '{}'); } catch { /* ok */ }
  const premio = (ic: string, t: string, p: any, sufixo: string) =>
    p ? h('div', { class: 'premio' }, h('div', { class: 'ic' }, ic), h('div', { class: 't' }, t), h('div', { class: 'n' }, p.nome), h('div', { class: 't' }, `${p.valor} ${sufixo}`)) : null;
  const camp = dados.campeao;
  raiz.append(h('div', { class: 'tela podio', style: 'justify-content:center' },
    h('div', { class: 'trofeu' }, '🏆'),
    h('div', { style: 'font-size:22px;font-weight:800' }, 'Campeão da Arena'),
    h('div', { class: 'campeao' }, camp ? `${CLASSES[camp.classe as ClassId]?.icone ?? ''} ${camp.nome}` : '—'),
    camp?.id === room.sessionId ? h('div', { style: 'font-size:26px;margin-top:6px' }, '🎉 É VOCÊ! PARABÉNS! 🎉') : null,
    h('div', { class: 'premios' },
      premio('🧠', 'Mais acertos', dados.acertos, 'respostas certas'),
      premio('⚔️', 'Caçador de monstros', dados.monstros, 'monstros'),
      premio('💎', 'Colecionador', dados.colecao, 'pontos de itens'),
    ),
    h('div', { class: 'dica', style: 'margin-top:20px' }, 'Voltando para a sala em instantes…'),
  ));
}
