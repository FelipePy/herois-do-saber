import type { Room } from 'colyseus.js';
import {
  CLASSES, COR_RARIDADE, ESPECIAIS, NOME_MATERIA, NOME_RARIDADE, PODERES, PRECO, calcularStats, pontuacaoItem,
  type ClassId, type InventarioMsg, type ItemData, type PerguntaMsg, type ResultadoMsg, type Slot,
} from '@rpg/shared';
import { h, ui } from './dom';

function abrirModal(conteudo: HTMLElement, opts: { bloqueia?: boolean; aoFechar?: () => void } = {}) {
  const fundo = h('div', { class: `fundo-modal${opts.bloqueia ? ' bloqueia' : ''}` }, conteudo);
  fundo.addEventListener('pointerdown', e => { if (e.target === fundo && opts.aoFechar) opts.aoFechar(); });
  ui().append(fundo);
  return fundo;
}

// ------------------------------------------------------------------ pergunta
export class ModalPergunta {
  private fundo: HTMLElement | null = null;
  private botoes: HTMLButtonElement[] = [];
  private recompensa = h('div', { class: 'recompensa' });
  private timer: ReturnType<typeof setTimeout> | null = null;
  private onKey = (e: KeyboardEvent) => {
    const n = ['1', '2', '3', '4'].indexOf(e.key);
    if (n >= 0 && this.botoes[n] && !this.botoes[n].disabled) this.botoes[n].click();
    if (e.key === 'Escape' && this.podeFechar) this.fechar(true);
  };
  private podeFechar = false;

  constructor(private room: Room) {}

  get aberta() { return !!this.fundo; }

  mostrar(q: PerguntaMsg) {
    this.fechar(false);
    this.podeFechar = q.podeFechar;
    this.recompensa = h('div', { class: 'recompensa' });
    this.botoes = q.alternativas.map((a, i) => h('button', { class: 'alt', onclick: () => this.responder(i) }, a));
    const barra = h('i', { style: `animation: encolhe ${q.tempo}s linear forwards` });
    const origem = { bau: '🎁 Baú dourado! Acerte para ganhar um item ÉPICO', super: '⚡ Acerte para carregar seu Superpoder', pergaminho: '📜 Pergaminho: acerte para ganhar um item RARO',
      tesouro: '💎 Baú secreto! Acerte para abrir o tesouro do time', altar: '✨ Altar mágico! Acerte para liberar uma habilidade para o time' }[q.origem];
    const modal = h('div', { class: 'modal' },
      q.podeFechar ? h('button', { class: 'fechar', onclick: () => this.fechar(true) }, '✕') : null,
      h('div', { class: 'origem' }, origem),
      h('div', { style: 'text-align:center' }, h('span', { class: 'materia' }, NOME_MATERIA[q.materia])),
      h('div', { class: 'enunciado' }, q.enunciado),
      h('div', { class: 'alternativas' }, ...this.botoes),
      h('div', { class: 'cronometro' }, barra),
      this.recompensa,
    );
    this.fundo = abrirModal(modal, { bloqueia: q.origem !== 'super' || this.room.state.etapa !== 'arena' });
    window.addEventListener('keydown', this.onKey);
  }

  private responder(i: number) {
    this.botoes.forEach(b => (b.disabled = true));
    this.botoes[i]?.classList.add('escolhida');
    this.room.send('responder', { alternativa: i });
  }

  resultado(r: ResultadoMsg) {
    if (!this.fundo) return;
    this.botoes.forEach((b, i) => {
      b.disabled = true;
      if (i === r.correta) b.classList.add('certa');
      else if (b.classList.contains('escolhida')) b.classList.add('errada');
    });
    this.recompensa.className = `recompensa ${r.acertou ? 'bom' : 'ruim'}`;
    this.recompensa.textContent = (r.acertou ? '✅ Acertou! ' : '❌ Errou! ') + r.recompensa;
    this.timer = setTimeout(() => this.fechar(false), 2200);
  }

  fechar(avisarServidor: boolean) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (avisarServidor) this.room.send('fecharPergunta');
    this.fundo?.remove();
    this.fundo = null;
    window.removeEventListener('keydown', this.onKey);
  }
}

// ------------------------------------------------------------------ itens
/** Id do poder equipado no slot do meu herói. */
const eu0 = (room: Room, slot: 0 | 1 | 2): string => {
  const p = room.state.players.get(room.sessionId);
  return p ? [p.pw0, p.pw1, p.pw2][slot] : '';
};
const NOME_SLOT: Record<Slot, string> = { arma: 'Arma', armadura: 'Armadura', amuleto: 'Amuleto', botas: 'Botas' };
const NOME_STAT: Record<string, string> = { vida: '❤️ Vida', forca: '💪 Força', magia: '✨ Magia', velocidade: '👟 Veloc.', recarga: '⏱️ Recarga' };

function textoBonus(item: ItemData) {
  return Object.entries(item.bonus).map(([k, v]) => `${NOME_STAT[k] ?? k} +${k === 'recarga' ? Math.round((v as number) * 100) + '%' : v}`).join(' · ');
}

function cartaoItem(item: ItemData, classe: ClassId, extras: HTMLElement[] = [], melhor = false, campeao = false) {
  const cor = COR_RARIDADE[item.raridade];
  return h('div', { class: `item${campeao ? ' campeao' : ''}`, style: `border-color:${cor}` },
    campeao ? h('span', { class: 'trofeu-item', title: 'O melhor item desta parte para o seu herói' }, '🏆 Melhor') : null,
    melhor ? h('span', { class: 'seta', title: 'Melhor que o seu!' }, '⬆') : null,
    h('div', { class: 'linha', style: 'justify-content:flex-start;gap:8px;margin:0' },
      h('span', { class: 'item-ic' }, item.icone),
      h('div', {}, h('div', { class: 'item-nome', style: `color:${cor}` }, item.nome), h('div', { style: 'font-size:12px;opacity:.75' }, `${NOME_RARIDADE[item.raridade]} · ${NOME_SLOT[item.slot]}`)),
    ),
    h('div', { class: 'bonus' }, textoBonus(item)),
    item.tag ? h('div', { class: 'afin', style: item.tag === classe ? '' : 'opacity:.55' }, `${item.tag === classe ? '⭐ ' : ''}Combina com ${CLASSES[item.tag].nome} (+30%)`) : null,
    item.especial ? h('div', { class: 'esp' }, `✦ ${ESPECIAIS[item.especial]}`) : null,
    extras.length ? h('div', { class: 'linha' }, ...extras) : null,
  );
}

export class ModalMochila {
  inv: InventarioMsg = { mochila: [], equip: {}, grimorio: [] };
  private fundo: HTMLElement | null = null;
  private corpo = h('div');
  private aba: 'itens' | 'poderes' = 'itens';
  private abas = h('div', { class: 'abas' });
  private onKey = (e: KeyboardEvent) => { if (['Escape', 'i', 'I', 'Tab'].includes(e.key)) { e.preventDefault(); this.fechar(); } };

  constructor(private room: Room) {}

  get aberta() { return !!this.fundo; }

  /** Quantos itens na mochila são melhores que o equipado */
  melhores(): number {
    const classe = this.classe();
    return this.inv.mochila.filter(i => this.ehMelhor(i, classe)).length;
  }

  private classe(): ClassId { return (this.room.state.players.get(this.room.sessionId)?.classe ?? 'mago') as ClassId; }
  private ehMelhor(item: ItemData, classe: ClassId) {
    const atual = this.inv.equip[item.slot];
    return !atual || pontuacaoItem(item, classe) > pontuacaoItem(atual, classe);
  }

  /** Melhor item de cada parte (equipado ou na mochila) para a classe. */
  private campeoes(classe: ClassId): Set<ItemData> {
    const melhores = new Map<Slot, ItemData>();
    for (const it of [...Object.values(this.inv.equip), ...this.inv.mochila]) {
      if (!it) continue;
      const m = melhores.get(it.slot);
      if (!m || pontuacaoItem(it, classe) > pontuacaoItem(m, classe)) melhores.set(it.slot, it);
    }
    return new Set(melhores.values());
  }

  /** Itens que o botão "Esvaziar" vai tirar (mesma regra do servidor). */
  private inuteis(classe: ClassId) {
    return this.inv.mochila.filter(it => (it.tag && it.tag !== classe) || !this.ehMelhor(it, classe)).length;
  }

  atualizar(inv: InventarioMsg) {
    this.inv = inv;
    if (this.fundo) this.render();
  }

  abrir() {
    if (this.fundo) return this.fechar();
    const modal = h('div', { class: 'modal', style: 'width:min(900px,100%)' },
      h('button', { class: 'fechar', onclick: () => this.fechar() }, '✕'),
      h('h2', { style: 'margin:0 0 10px;text-align:center' }, '🎒 Mochila'),
      this.abas,
      this.corpo,
    );
    this.fundo = abrirModal(modal, { aoFechar: () => this.fechar() });
    window.addEventListener('keydown', this.onKey);
    this.render();
  }

  fechar() {
    this.fundo?.remove();
    this.fundo = null;
    window.removeEventListener('keydown', this.onKey);
  }

  private render() {
    const classe = this.classe();
    const s = calcularStats(classe, this.inv.equip);
    const naArena = this.room.state.etapa === 'arena';
    const campeoes = this.campeoes(classe);
    const slots = (['arma', 'armadura', 'amuleto', 'botas'] as Slot[]).map(slot => {
      const it = this.inv.equip[slot];
      return h('div', { class: 'slot', style: it ? `border-color:${COR_RARIDADE[it.raridade]}` : '' },
        h('div', { class: 'rot' }, NOME_SLOT[slot], it && campeoes.has(it) ? h('span', { title: 'Já é o melhor que você tem' }, ' 🏆') : null),
        it ? [h('div', { class: 'item-ic' }, it.icone), h('div', { class: 'item-nome', style: `color:${COR_RARIDADE[it.raridade]}` }, it.nome), h('div', { style: 'font-size:11px;opacity:.85' }, textoBonus(it))]
          : h('div', { style: 'opacity:.4;font-size:30px' }, '—'),
      );
    });
    const itens = [...this.inv.mochila]
      .sort((a, b) => pontuacaoItem(b, classe) - pontuacaoItem(a, classe))
      .map(it => cartaoItem(it, classe, [
        h('button', { class: 'botao verde peq', disabled: naArena, onclick: () => this.room.send('equipar', { itemId: it.id }) }, 'Equipar'),
        h('button', { class: 'botao vermelho peq', onclick: () => this.room.send('descartar', { itemId: it.id }) }, '🗑️'),
      ], this.ehMelhor(it, classe), campeoes.has(it)));
    const nInuteis = this.inuteis(classe);
    const melhoresFora = this.melhores();
    const botoes = h('div', { class: 'linha', style: 'margin:0 0 8px' },
      h('button', { class: 'botao verde peq', disabled: naArena || !melhoresFora, title: 'Equipa o melhor item de cada parte',
        onclick: () => this.room.send('autoEquipar') }, `✨ Equipar melhores${melhoresFora ? ` (${melhoresFora})` : ''}`),
      h('button', { class: 'botao vermelho peq', disabled: !nInuteis, title: 'Tira itens piores que os equipados e itens de outras classes',
        onclick: () => confirm(`Remover ${nInuteis} ${nInuteis === 1 ? 'item' : 'itens'} que não servem para o seu herói?`) && this.room.send('esvaziar') },
        `🧹 Esvaziar mochila${nInuteis ? ` (${nInuteis})` : ''}`),
    );
    const novos = this.inv.grimorio.filter(id => ![eu0(this.room, 0), eu0(this.room, 1), eu0(this.room, 2)].includes(id)).length;
    const aba = (id: 'itens' | 'poderes', rotulo: string, selo = 0) => h('button', {
      class: `aba${this.aba === id ? ' sel' : ''}`, onclick: () => { this.aba = id; this.render(); },
    }, rotulo, selo ? h('span', { class: 'selo-aba' }, String(selo)) : null);
    this.abas.replaceChildren(aba('itens', '🎒 Itens', this.melhores()), aba('poderes', '⚡ Habilidades', novos));
    if (this.aba === 'poderes') {
      this.corpo.replaceChildren(this.poderes(naArena));
      return;
    }
    this.corpo.replaceChildren(
      h('div', { class: 'stats' },
        h('span', {}, `❤️ ${s.vida}`), h('span', {}, `💪 ${Math.round(s.forca)}`), h('span', {}, `✨ ${Math.round(s.magia)}`),
        h('span', {}, `👟 ${Math.round(s.velocidade)}`), h('span', {}, `⏱️ -${Math.round(s.recarga * 100)}%`)),
      h('div', { class: 'slots' }, ...slots),
      naArena ? h('div', { class: 'dica' }, 'Na arena não dá para trocar de equipamento.') : '',
      h('div', { class: 'secao', style: 'margin-top:4px' }, `Itens guardados (${this.inv.mochila.length}/12)`),
      botoes,
      itens.length ? h('div', { class: 'itens' }, ...itens) : h('div', { class: 'dica' }, 'Derrote monstros e abra baús 🎁 para achar itens!'),
    );
  }

  /** Poderes equipados nos 3 botões + poderes aprendidos (Tomos de Poder). */
  private poderes(naArena: boolean) {
    const eu = this.room.state.players.get(this.room.sessionId);
    if (!eu) return '';
    const equipados = [eu.pw0, eu.pw1, eu.pw2] as string[];
    const slots = equipados.map((id, i) => {
      const d = PODERES[id];
      return h('div', { class: `slot poder-slot${i === 2 ? ' eh-super' : ''}` },
        h('div', { class: 'rot' }, i === 2 ? 'Botão 3 · Super' : `Botão ${i + 1}`),
        h('div', { class: 'item-ic' }, d?.icone ?? '—'), h('div', { class: 'item-nome' }, d?.nome ?? ''));
    });
    const cartoes = this.inv.grimorio.map(id => {
      const d = PODERES[id];
      if (!d) return null;
      const onde = equipados.indexOf(id);
      const botao = (slot: 0 | 1 | 2) => h('button', {
        class: 'botao peq', disabled: naArena || onde === slot,
        onclick: () => this.room.send('equiparPoder', { poderId: id, slot }),
      }, onde === slot ? `No ${slot + 1} ✓` : `Pôr no ${slot + 1}`);
      return h('div', { class: `item poder-card${d.super ? ' eh-super' : ''}${onde >= 0 ? ' equipado' : ''}` },
        h('div', { class: 'linha', style: 'justify-content:flex-start;gap:8px;margin:0' },
          h('span', { class: 'item-ic' }, d.icone),
          h('div', {}, h('div', { class: 'item-nome' }, d.nome), h('div', { style: 'font-size:12px;opacity:.75' },
            d.super ? '⚡ Superpoder' : `Recarga ${d.recarga}s`, d.classe ? '' : ' · 📖 encontrado'))),
        h('div', { class: 'bonus' }, d.descricao),
        h('div', { class: 'linha' }, ...(d.super ? [botao(2)] : [botao(0), botao(1)])),
      );
    });
    return h('div', {},
      h('div', { class: 'secao', style: 'margin-top:4px' }, '⚡ Poderes'),
      h('div', { class: 'slots poderes-slots' }, ...slots),
      h('div', { class: 'itens' }, ...cartoes),
      h('div', { class: 'dica' }, 'Ache 📖 Tomos de Poder nas fases para aprender poderes novos e montar sua build!'),
    );
  }
}

// ------------------------------------------------------------------ loja
export class ModalLoja {
  private fundo: HTMLElement | null = null;
  private moedas = h('div', { style: 'text-align:center;font-size:22px;font-weight:900' });
  private tempo = h('div', { class: 'dica', style: 'margin:0' });

  constructor(private room: Room, private abrirMochila: () => void) {}

  get aberta() { return !!this.fundo; }

  abrir() {
    if (this.fundo) return;
    const produto = (ic: string, nome: string, desc: string, preco: number, acao: () => void) => h('div', { class: 'produto' },
      h('div', { class: 'ic' }, ic), h('div', { style: 'font-weight:900;font-size:18px' }, nome), h('div', { style: 'font-size:14px;opacity:.85' }, desc),
      h('button', { class: 'botao peq', onclick: acao }, `🪙 ${preco}`));
    const modal = h('div', { class: 'modal' },
      h('h2', { style: 'margin:0;text-align:center' }, '🛒 Loja do Mago Mercador'),
      this.tempo,
      this.moedas,
      h('div', { class: 'produtos' },
        produto('🧪', 'Poção de Vida', 'Recupera metade da vida (máx. 3)', PRECO.pocao, () => this.room.send('comprar', { produto: 'pocao' })),
        produto('📜', 'Pergaminho', 'Responda uma pergunta e ganhe um item RARO ou melhor', PRECO.pergaminho, () => this.room.send('comprar', { produto: 'pergaminho' })),
      ),
      h('div', { class: 'linha' }, h('button', { class: 'botao sec', onclick: () => this.abrirMochila() }, '🎒 Equipar itens')),
      h('div', { class: 'dica' }, 'Prepare-se! Depois da loja começa a batalha final na Arena ⚔️'),
    );
    this.fundo = abrirModal(modal);
    this.atualizar();
  }

  atualizar() {
    if (!this.fundo) return;
    const eu = this.room.state.players.get(this.room.sessionId);
    this.moedas.textContent = `Você tem 🪙 ${eu?.moedas ?? 0} · 🧪 ${eu?.pocoes ?? 0}/3`;
    this.tempo.textContent = `A arena começa em ${this.room.state.tempo}s`;
  }

  fechar() {
    this.fundo?.remove();
    this.fundo = null;
  }
}
