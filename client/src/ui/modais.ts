import type { Room } from 'colyseus.js';
import {
  CLASSES, COR_RARIDADE, ESPECIAIS, NOME_MATERIA, NOME_RARIDADE, PRECO, calcularStats, pontuacaoItem,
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
    const origem = { bau: '🎁 Baú dourado! Acerte para ganhar um item ÉPICO', super: '⚡ Acerte para carregar seu Superpoder', pergaminho: '📜 Pergaminho: acerte para ganhar um item RARO' }[q.origem];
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
const NOME_SLOT: Record<Slot, string> = { arma: 'Arma', armadura: 'Armadura', amuleto: 'Amuleto', botas: 'Botas' };
const NOME_STAT: Record<string, string> = { vida: '❤️ Vida', forca: '💪 Força', magia: '✨ Magia', velocidade: '👟 Veloc.', recarga: '⏱️ Recarga' };

function textoBonus(item: ItemData) {
  return Object.entries(item.bonus).map(([k, v]) => `${NOME_STAT[k] ?? k} +${k === 'recarga' ? Math.round((v as number) * 100) + '%' : v}`).join(' · ');
}

function cartaoItem(item: ItemData, classe: ClassId, extras: HTMLElement[] = [], melhor = false) {
  const cor = COR_RARIDADE[item.raridade];
  return h('div', { class: 'item', style: `border-color:${cor}` },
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
  inv: InventarioMsg = { mochila: [], equip: {} };
  private fundo: HTMLElement | null = null;
  private corpo = h('div');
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

  atualizar(inv: InventarioMsg) {
    this.inv = inv;
    if (this.fundo) this.render();
  }

  abrir() {
    if (this.fundo) return this.fechar();
    const modal = h('div', { class: 'modal', style: 'width:min(900px,100%)' },
      h('button', { class: 'fechar', onclick: () => this.fechar() }, '✕'),
      h('h2', { style: 'margin:0 0 10px;text-align:center' }, '🎒 Mochila'),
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
    const slots = (['arma', 'armadura', 'amuleto', 'botas'] as Slot[]).map(slot => {
      const it = this.inv.equip[slot];
      return h('div', { class: 'slot', style: it ? `border-color:${COR_RARIDADE[it.raridade]}` : '' },
        h('div', { class: 'rot' }, NOME_SLOT[slot]),
        it ? [h('div', { class: 'item-ic' }, it.icone), h('div', { class: 'item-nome', style: `color:${COR_RARIDADE[it.raridade]}` }, it.nome), h('div', { style: 'font-size:11px;opacity:.85' }, textoBonus(it))]
          : h('div', { style: 'opacity:.4;font-size:30px' }, '—'),
      );
    });
    const itens = [...this.inv.mochila]
      .sort((a, b) => pontuacaoItem(b, classe) - pontuacaoItem(a, classe))
      .map(it => cartaoItem(it, classe, [
        h('button', { class: 'botao verde peq', disabled: naArena, onclick: () => this.room.send('equipar', { itemId: it.id }) }, 'Equipar'),
        h('button', { class: 'botao vermelho peq', onclick: () => this.room.send('descartar', { itemId: it.id }) }, '🗑️'),
      ], this.ehMelhor(it, classe)));
    this.corpo.replaceChildren(
      h('div', { class: 'stats' },
        h('span', {}, `❤️ ${s.vida}`), h('span', {}, `💪 ${Math.round(s.forca)}`), h('span', {}, `✨ ${Math.round(s.magia)}`),
        h('span', {}, `👟 ${Math.round(s.velocidade)}`), h('span', {}, `⏱️ -${Math.round(s.recarga * 100)}%`)),
      h('div', { class: 'slots' }, ...slots),
      naArena ? h('div', { class: 'dica' }, 'Na arena não dá para trocar de equipamento.') : '',
      h('div', { class: 'secao', style: 'margin-top:4px' }, `Itens guardados (${this.inv.mochila.length}/12)`),
      itens.length ? h('div', { class: 'itens' }, ...itens) : h('div', { class: 'dica' }, 'Derrote monstros e abra baús 🎁 para achar itens!'),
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
