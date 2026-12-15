import {
  BAUS_POR_FASE, BAU_RESPAWN_S, CHEFE_AJUDA_MIN, ORBE_CARGA, ORBE_INTERVALO_S, ORBE_MAX, nivelFase, CONFIG_LIMITES, PODERES, PODERES_EXTRAS, RARIDADE_PADRAO, poderesIniciais, pontuacaoItem, type ConfigPartida, type Rarity, BaralhoPerguntas, CINTO_MAX, CLASSES, CLASS_IDS, CORES_JOGADOR, MOCHILA_MAX, MOSTRA_RESPOSTA_S, NUM_FASES,
  PERGUNTA_INTERVALO_S, PERGUNTA_TEMPO_S, POCAO_CURA, POCAO_RECARGA, PONTOS_RARIDADE, PRECO, RAIO_JOGADOR, RESPAWN_S,
  TEMAS, TEMPOS_NORMAL, TEMPOS_RAPIDO, ZONA_DANO_POR_S, calcularStats, gerarItem, mulberry32, semResposta,
  type ClassDef, type ClassId, type Equipamento, type EspecialId, type Etapa, type FxMsg, type InventarioMsg, type ItemData,
  type Nivel, type OrigemPergunta, type PerguntaMsg, type Question, type ResultadoMsg, type Rng, type Slot, type Stats,
  type Tempos, type StatusTipo, type AvisoMsg, HABILIDADES, NUM_FASES_CASTELO,
} from '@rpg/shared';
import { ChestState, GameState, LootState, OrbState, PlayerState } from '../schema';
import { colide, gerarMapa, normalizar, pontoLivre, resolverColisao, dist } from './world';
import { atualizarChefe, criarChefe } from './chefe';
import { Castelo } from './castelo';
import { atualizarBots, removerBots, type EstadoBot } from './bots';
import { atualizarAreas, atualizarProjeteis, ataqueBasico, usarPoder, type AreaData, type ProjData } from './combate';
import { atualizarMonstros, spawnInicial, type MonsterData } from './monstros';

export interface Timers {
  basico: number; cd0: number; cd1: number; pocao: number;
  escudo: number; invis: number; urso: number; clones: number; invul: number; rapidez: number;
  lento: number; congelado: number; preso: number; protegido: number;
}

export interface PlayerData {
  s: PlayerState;
  classe: ClassDef;
  stats: Stats;
  input: { x: number; y: number };
  mochila: ItemData[];
  equip: Equipamento;
  especiais: Set<EspecialId>;
  baralho: BaralhoPerguntas;
  pergunta: { q: Question; origem: OrigemPergunta; expira: number } | null;
  ultimaPergunta: number;
  t: Timers;
  vidaPctAnterior: number;
  ultimoAvisoMochila: number;
  /** poderes aprendidos (ids de PODERES) */
  grimorio: string[];
  /** segurando o ataque básico */
  atacando: boolean;
  /** direção do ataque básico; null = mira automática */
  mira: { x: number; y: number } | null;
  /** bot da Arena (controlado pelo servidor) */
  bot?: EstadoBot;
}

export interface SimCallbacks {
  enviar(pid: string, tipo: string, msg: unknown): void;
}

const timersZerados = (): Timers => ({
  basico: 0, cd0: 0, cd1: 0, pocao: 0, escudo: 0, invis: 0, urso: 0, clones: 0, invul: 0, rapidez: 0,
  lento: 0, congelado: 0, preso: 0, protegido: 0,
});

export class Sim {
  state = new GameState();
  agora = 0;
  rng: Rng;
  tempos: Tempos;
  players = new Map<string, PlayerData>();
  monsters = new Map<string, MonsterData>();
  projs = new Map<string, ProjData>();
  areas = new Map<string, AreaData>();
  fx: FxMsg[] = [];
  muralhas: { ids: string[]; fim: number }[] = [];
  proxSpawn = 0;
  private fimEtapa = 0;
  private inicioArena = 0;
  private proxId = 0;
  private seedPartida = 1;
  /** temas (0..4) sorteados para as fases desta partida */
  temasPartida: number[] = [];
  /** momentos em que um baú aberto reaparece */
  private filaBaus: number[] = [];
  private proxOrbe = 0;
  config: ConfigPartida;
  /** simulação do modo Castelo (quando ativo) */
  castelo: Castelo | null = null;
  /** Há um telão conectado? (no modo Castelo é ele quem escolhe as fases no mapa) — o GameRoom preenche */
  telaoConectado: () => boolean = () => false;

  constructor(public banco: Question[], public cb: SimCallbacks, opts: { rapido?: boolean; seed?: number; tempos?: Partial<Tempos> } = {}) {
    this.rng = mulberry32(opts.seed ?? Date.now());
    this.tempos = { ...(opts.rapido ? TEMPOS_RAPIDO : TEMPOS_NORMAL), ...opts.tempos };
    this.state.rapido = !!opts.rapido;
    this.config = { modo: 'arena', fases: NUM_FASES, tempoFase: this.tempos.fase, tempoChefe: this.tempos.chefe, chanceDrop: 1, raridade: [...RARIDADE_PADRAO], habilidadesIniciais: [], fasesLiberadas: 1 };
    this.publicarConfig();
  }

  get numFases() { return this.config.fases; }

  /** Muda as opções da partida (só na sala de espera). */
  configurar(c: Partial<ConfigPartida>) {
    if (this.etapa !== 'lobby' || !c) return;
    const lim = (v: unknown, [a, b]: readonly [number, number], atual: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : atual;
    };
    const k = this.config;
    if (c.modo === 'arena' || c.modo === 'castelo') k.modo = c.modo;
    k.fases = Math.round(lim(c.fases, CONFIG_LIMITES.fases, k.fases));
    k.tempoFase = Math.round(lim(c.tempoFase, CONFIG_LIMITES.tempoFase, k.tempoFase));
    k.tempoChefe = Math.round(lim(c.tempoChefe, CONFIG_LIMITES.tempoChefe, k.tempoChefe));
    k.chanceDrop = Math.round(lim(c.chanceDrop, CONFIG_LIMITES.chanceDrop, k.chanceDrop) * 100) / 100;
    if (Array.isArray(c.raridade) && c.raridade.length === 4) {
      const r = c.raridade.map((v, i) => Math.round(lim(v, CONFIG_LIMITES.raridade, k.raridade[i]))) as ConfigPartida['raridade'];
      if (r.some(v => v > 0)) k.raridade = r;
    }
    if (Array.isArray(c.habilidadesIniciais)) k.habilidadesIniciais = [...new Set(c.habilidadesIniciais.map(String).filter(h => h in HABILIDADES))];
    if (c.fasesLiberadas !== undefined) k.fasesLiberadas = Math.round(lim(c.fasesLiberadas, [1, NUM_FASES_CASTELO], k.fasesLiberadas));
    this.tempos.fase = k.tempoFase;
    this.tempos.chefe = k.tempoChefe;
    this.publicarConfig();
  }

  private publicarConfig() {
    this.state.config = JSON.stringify(this.config);
    this.state.numFases = this.config.fases;
    this.state.modo = this.config.modo;
  }

  /** Item sorteado com as raridades escolhidas pelo adulto. */
  novoItem(minimo: Rarity = 'comum') {
    return gerarItem(this.nivel, this.rng, minimo, this.config.raridade);
  }

  id(prefixo: string) { return `${prefixo}${++this.proxId}`; }
  get etapa() { return this.state.etapa as Etapa; }
  get fase() { return this.state.fase; }
  get obstaculos() { return this.state.obstaculos; }
  aviso(pid: string, texto: string, tipo: AvisoMsg['tipo'] = 'info') { this.cb.enviar(pid, 'aviso', { texto, tipo } satisfies AvisoMsg); }
  /** Nível de poder da fase atual (1..5) para itens e monstros. */
  get nivel() { return nivelFase(Math.max(1, this.fase), this.numFases); }

  /** Enche a barra do Superpoder (0..3). */
  darCarga(p: PlayerData, v: number, avisar = true) {
    if (!(v > 0) || p.s.superCarga >= 3) return;
    p.s.superCarga = Math.min(3, Math.round((p.s.superCarga + v) * 100) / 100);
    if (p.s.superCarga >= 3 && avisar) this.aviso(p.s.id, 'SUPERPODER CARREGADO! ⚡ Use o botão 3', 'bom');
  }

  /** Conta ajuda (dano ou cura de aliados) na luta contra o chefão. */
  registrarAjudaChefe(p: PlayerData, v: number) {
    const chefe = this.state.chefe ? this.monsters.get(this.state.chefe) : undefined;
    if (!chefe?.chefe || !(v > 0)) return;
    chefe.chefe.ajuda.set(p.s.id, (chefe.chefe.ajuda.get(p.s.id) ?? 0) + v);
  }

  // ------------------------------------------------------------------ jogadores
  nomeEmUso(nome: string, exceto?: string) {
    const n = nome.trim().toLowerCase();
    return [...this.players.values()].some(p => p.s.id !== exceto && p.s.nome.toLowerCase() === n);
  }

  adicionarJogador(pid: string, o: { nome?: string; classe?: ClassId; cor?: string; nivel?: Nivel }) {
    const s = new PlayerState();
    s.id = pid;
    s.nome = limparNome(o.nome) || `Herói ${this.players.size + 1}`;
    s.classe = CLASS_IDS.includes(o.classe as ClassId) ? (o.classe as ClassId) : 'mago';
    const usadas = new Set([...this.players.values()].map(p => p.s.cor));
    s.cor = o.cor && CORES_JOGADOR.includes(o.cor) ? o.cor : CORES_JOGADOR.find(c => !usadas.has(c)) ?? CORES_JOGADOR[0];
    s.nivel = ['facil', 'medio', 'dificil'].includes(o.nivel as string) ? (o.nivel as Nivel) : 'facil';
    const p: PlayerData = {
      s, classe: CLASSES[s.classe as ClassId], stats: calcularStats(s.classe as ClassId, {}), input: { x: 0, y: 0 },
      mochila: [], equip: {}, especiais: new Set(), baralho: new BaralhoPerguntas(this.banco, s.nivel as Nivel, this.rng),
      pergunta: null, ultimaPergunta: -99, t: timersZerados(), vidaPctAnterior: 1, ultimoAvisoMochila: -99,
      grimorio: [], atacando: false, mira: null,
    };
    this.players.set(pid, p);
    this.state.players.set(pid, s);
    this.resetarPoderes(p);
    this.recalcular(p, true);
    s.x = this.state.mapaW / 2; s.y = this.state.mapaH / 2;
    return p;
  }

  atualizarPerfil(pid: string, o: { nome?: string; classe?: ClassId; cor?: string; nivel?: Nivel }) {
    const p = this.players.get(pid);
    if (!p || this.etapa !== 'lobby') return;
    if (o.nome !== undefined) {
      const nome = limparNome(o.nome);
      if (nome && !this.nomeEmUso(nome, pid)) p.s.nome = nome;
      else if (nome) this.aviso(pid, 'Esse apelido já está em uso!', 'ruim');
    }
    if (o.classe && CLASS_IDS.includes(o.classe)) { p.s.classe = o.classe; p.classe = CLASSES[o.classe]; this.resetarPoderes(p); this.recalcular(p, true); }
    if (o.cor && CORES_JOGADOR.includes(o.cor)) p.s.cor = o.cor;
    if (o.nivel && ['facil', 'medio', 'dificil'].includes(o.nivel)) {
      p.s.nivel = o.nivel;
      p.baralho = new BaralhoPerguntas(this.banco, o.nivel, this.rng);
    }
  }

  removerJogador(pid: string) {
    this.players.delete(pid);
    this.state.players.delete(pid);
    if (this.players.size === 0 && this.etapa !== 'lobby') this.voltarLobby();
  }

  /** Poderes da classe nos 3 slots e grimório só com eles. */
  resetarPoderes(p: PlayerData) {
    const ini = poderesIniciais(p.s.classe as ClassId);
    p.grimorio = [...ini];
    [p.s.pw0, p.s.pw1, p.s.pw2] = ini;
  }

  /** Aprende um poder novo (Tomo de Poder). */
  darPoder(p: PlayerData, id: string) {
    const def = PODERES[id];
    if (!def) return;
    if (p.grimorio.includes(id)) {
      p.s.moedas += 5;
      this.aviso(p.s.id, `Você já conhece ${def.icone} ${def.nome}. Ganhou 🪙 5`, 'info');
      return;
    }
    p.grimorio.push(id);
    this.enviarInventario(p);
    this.aviso(p.s.id, `Novo poder: ${def.icone} ${def.nome}${def.super ? ' (Super)' : ''}! Equipe na mochila 🎒`, 'bom');
    this.fx.push({ t: 'levelup', x: p.s.x, y: p.s.y - 40, texto: `📖 ${def.icone} ${def.nome}` });
  }

  /** Sorteia um poder extra que o jogador ainda não tem (se houver). */
  sortearPoder(p?: PlayerData): string {
    const novos = PODERES_EXTRAS.filter(id => !p?.grimorio.includes(id));
    const lista = novos.length ? novos : PODERES_EXTRAS;
    return lista[Math.floor(this.rng() * lista.length)];
  }

  equiparPoder(pid: string, poderId: string, slot: 0 | 1 | 2) {
    const p = this.players.get(pid);
    const def = PODERES[poderId];
    if (!p || !def || !p.grimorio.includes(poderId) || ![0, 1, 2].includes(slot)) return;
    if (this.etapa === 'arena') return this.aviso(pid, 'Na arena não dá para trocar de poder!', 'ruim');
    if (def.super !== (slot === 2)) return this.aviso(pid, def.super ? 'Superpoderes vão no slot 3 ⚡' : 'Esse poder vai no slot 1 ou 2', 'ruim');
    const chave = (['pw0', 'pw1', 'pw2'] as const)[slot];
    if (slot < 2) {
      const outro = slot === 0 ? 'pw1' : 'pw0';
      if (p.s[outro] === poderId) p.s[outro] = p.s[chave]; // troca de lugar
    }
    p.s[chave] = poderId;
    // trocar de poder não zera a recarga
    if (slot < 2) {
      const cd = slot === 0 ? 'cd0' : 'cd1';
      p.t[cd] = Math.max(p.t[cd], this.agora + 1);
    }
    this.recalcular(p);
    this.enviarInventario(p);
  }

  recalcular(p: PlayerData, cheio = false) {
    const pct = p.s.vidaMax > 0 ? p.s.vida / p.s.vidaMax : 1;
    p.stats = calcularStats(p.s.classe as ClassId, p.equip);
    p.s.vidaMax = p.stats.vida;
    p.s.vida = cheio ? p.stats.vida : Math.max(1, Math.round(p.stats.vida * pct));
    p.s.vel = Math.round(p.stats.velocidade);
    p.especiais = new Set(Object.values(p.equip).flatMap(i => (i?.especial ? [i.especial] : [])));
    p.s.colecao = [...p.mochila, ...Object.values(p.equip)].reduce((t, i) => t + (i ? PONTOS_RARIDADE[i.raridade] : 0), 0);
    p.s.cdMax0 = (PODERES[p.s.pw0] ?? p.classe.poderes[0]).recarga * (1 - p.stats.recarga);
    p.s.cdMax1 = (PODERES[p.s.pw1] ?? p.classe.poderes[1]).recarga * (1 - p.stats.recarga);
  }

  enviarInventario(p: PlayerData) {
    this.cb.enviar(p.s.id, 'inventario', { mochila: p.mochila, equip: p.equip, grimorio: p.grimorio } satisfies InventarioMsg);
  }

  /** Reenvia ao jogador o que só ele recebe (após reconectar). */
  sincronizarPrivado(pid: string) {
    const p = this.players.get(pid);
    if (!p) return;
    this.enviarInventario(p);
    if (p.pergunta) this.enviarPergunta(p);
  }

  // ------------------------------------------------------------------ itens
  darItem(p: PlayerData, item: ItemData): boolean {
    if (!p.equip[item.slot]) {
      p.equip[item.slot] = item;
    } else if (p.mochila.length < MOCHILA_MAX) {
      p.mochila.push(item);
    } else {
      return false;
    }
    this.recalcular(p);
    this.enviarInventario(p);
    return true;
  }

  equipar(pid: string, itemId: string) {
    const p = this.players.get(pid);
    if (!p) return;
    if (this.etapa === 'arena') return this.aviso(pid, 'Na arena não dá para trocar de equipamento!', 'ruim');
    const i = p.mochila.findIndex(it => it.id === itemId);
    if (i < 0) return;
    const item = p.mochila[i];
    const atual = p.equip[item.slot];
    p.mochila.splice(i, 1);
    if (atual) p.mochila.push(atual);
    p.equip[item.slot] = item;
    this.recalcular(p);
    this.enviarInventario(p);
  }

  /** Tira da mochila o que é pior que o equipado e o que é de outra classe. */
  esvaziar(pid: string) {
    const p = this.players.get(pid);
    if (!p) return;
    const classe = p.s.classe as ClassId;
    const antes = p.mochila.length;
    p.mochila = p.mochila.filter(it => {
      if (it.tag && it.tag !== classe) return false;
      const atual = p.equip[it.slot];
      return !atual || pontuacaoItem(it, classe) > pontuacaoItem(atual, classe);
    });
    const tirados = antes - p.mochila.length;
    this.recalcular(p);
    this.enviarInventario(p);
    this.aviso(pid, tirados ? `🧹 ${tirados} ${tirados === 1 ? 'item removido' : 'itens removidos'}` : 'Nada para remover: tudo na mochila é útil!', tirados ? 'bom' : 'info');
  }

  /** Equipa o melhor item de cada parte (equipado + mochila) para a classe. */
  autoEquipar(pid: string) {
    const p = this.players.get(pid);
    if (!p) return;
    if (this.etapa === 'arena') return this.aviso(pid, 'Na arena não dá para trocar de equipamento!', 'ruim');
    const classe = p.s.classe as ClassId;
    let trocas = 0;
    for (const slot of ['arma', 'armadura', 'amuleto', 'botas'] as Slot[]) {
      const atual = p.equip[slot] ?? null;
      let melhor = atual;
      for (const it of p.mochila) {
        if (it.slot === slot && (!melhor || pontuacaoItem(it, classe) > pontuacaoItem(melhor, classe))) melhor = it;
      }
      if (!melhor || melhor === atual) continue;
      p.mochila = p.mochila.filter(it => it !== melhor);
      if (atual) p.mochila.push(atual);
      p.equip[slot] = melhor;
      trocas++;
    }
    this.recalcular(p);
    this.enviarInventario(p);
    this.aviso(pid, trocas ? `✨ ${trocas} ${trocas === 1 ? 'item equipado' : 'itens equipados'}!` : 'Você já está com os melhores itens!', trocas ? 'bom' : 'info');
  }

  descartar(pid: string, itemId: string) {
    const p = this.players.get(pid);
    if (!p) return;
    p.mochila = p.mochila.filter(it => it.id !== itemId);
    this.recalcular(p);
    this.enviarInventario(p);
  }

  soltarLoot(x: number, y: number, item: ItemData, dono: string) {
    const l = new LootState();
    l.id = this.id('l');
    l.x = Math.round(x + (this.rng() - 0.5) * 30);
    l.y = Math.round(y + (this.rng() - 0.5) * 30);
    l.icone = item.icone;
    l.raridade = item.raridade;
    l.dono = dono;
    this.state.loots.set(l.id, l);
    this.lootItens.set(l.id, { item, donoAte: this.agora + 5 });
  }
  lootItens = new Map<string, { item?: ItemData; poder?: string; donoAte: number }>();

  /** Tomo de Poder no chão. */
  soltarPoder(x: number, y: number, poder: string, dono: string) {
    const l = new LootState();
    l.id = this.id('l');
    l.x = Math.round(x); l.y = Math.round(y);
    l.icone = PODERES[poder]?.icone ?? '📖';
    l.raridade = 'poder';
    l.dono = dono;
    this.state.loots.set(l.id, l);
    this.lootItens.set(l.id, { poder, donoAte: this.agora + 5 });
  }

  // ------------------------------------------------------------------ perguntas
  pedirPergunta(pid: string) {
    const p = this.players.get(pid);
    if (!p || !p.s.vivo || p.pergunta) return;
    if (!['fase', 'arena', 'loja'].includes(this.etapa)) return;
    if (p.s.superCarga >= 3) return this.aviso(pid, 'Seu Superpoder já está carregado! Use-o! ⚡', 'bom');
    const espera = PERGUNTA_INTERVALO_S - (this.agora - p.ultimaPergunta);
    if (espera > 0) return this.aviso(pid, `Espere ${Math.ceil(espera)}s para a próxima pergunta.`);
    this.abrirPergunta(p, 'super');
  }

  abrirPergunta(p: PlayerData, origem: OrigemPergunta) {
    p.pergunta = { q: p.baralho.proxima(), origem, expira: this.agora + PERGUNTA_TEMPO_S };
    p.ultimaPergunta = this.agora;
    p.input = { x: 0, y: 0 };
    this.enviarPergunta(p);
  }

  private enviarPergunta(p: PlayerData) {
    if (!p.pergunta) return;
    const { q, origem, expira } = p.pergunta;
    const msg: PerguntaMsg = { ...semResposta(q), tempo: Math.max(1, Math.round(expira - this.agora)), origem, podeFechar: origem === 'super' };
    this.cb.enviar(p.s.id, 'pergunta', msg);
  }

  /** Jogador protegido enquanto responde fora da arena. */
  protegido(p: PlayerData) {
    return (!!p.pergunta && this.etapa !== 'arena') || this.agora < p.t.protegido;
  }

  responder(pid: string, alternativa: number | null) {
    const p = this.players.get(pid);
    if (!p?.pergunta) return;
    const { q, origem } = p.pergunta;
    p.pergunta = null;
    const acertou = alternativa === q.correta;
    if (acertou) p.s.acertos++;
    let recompensa = '';
    if ((origem === 'tesouro' || origem === 'altar') && this.castelo) {
      recompensa = this.castelo.resposta(p, origem, acertou);
    } else if (origem === 'super') {
      if (acertou) {
        this.darCarga(p, 1, false);
        recompensa = p.s.superCarga >= 3 ? 'SUPERPODER CARREGADO! ⚡⚡⚡' : `Superpoder +1 (${Math.floor(p.s.superCarga)}/3)`;
      } else recompensa = 'Não foi dessa vez. Tente outra!';
    } else {
      const minimo = acertou ? (origem === 'bau' ? 'epico' : 'raro') : 'comum';
      const item = acertou ? this.novoItem(minimo) : { ...this.novoItem(), raridade: 'comum' as const };
      // baú acertado às vezes também tem um Tomo de Poder
      if (acertou && origem === 'bau' && this.rng() < 0.3) this.soltarPoder(p.s.x + 40, p.s.y, this.sortearPoder(p), pid);
      if (!acertou) item.especial = undefined;
      if (!this.darItem(p, item)) this.soltarLoot(p.s.x, p.s.y, item, pid);
      recompensa = `Você ganhou: ${item.icone} ${item.nome}`;
    }
    if (this.etapa !== 'arena') p.t.protegido = this.agora + MOSTRA_RESPOSTA_S;
    this.cb.enviar(pid, 'resultado', { acertou, correta: q.correta, recompensa } satisfies ResultadoMsg);
  }

  fecharPergunta(pid: string) {
    const p = this.players.get(pid);
    if (!p?.pergunta || p.pergunta.origem !== 'super') return;
    p.pergunta = null;
  }

  // ------------------------------------------------------------------ loja e poções
  comprar(pid: string, produto: 'pocao' | 'pergaminho') {
    const p = this.players.get(pid);
    if (!p || this.etapa !== 'loja') return;
    const preco = PRECO[produto];
    if (p.s.moedas < preco) return this.aviso(pid, 'Moedas insuficientes 🪙', 'ruim');
    if (produto === 'pocao') {
      if (p.s.pocoes >= CINTO_MAX) return this.aviso(pid, `Você já tem ${CINTO_MAX} poções!`, 'ruim');
      p.s.pocoes++;
    } else {
      if (p.pergunta) return;
      this.abrirPergunta(p, 'pergaminho');
    }
    p.s.moedas -= preco;
  }

  usarPocao(pid: string) {
    const p = this.players.get(pid);
    if (!p || !p.s.vivo || p.s.pocoes <= 0 || this.agora < p.t.pocao || p.s.vida >= p.s.vidaMax) return;
    if (this.etapa !== 'fase' && this.etapa !== 'arena') return;
    p.s.pocoes--;
    p.t.pocao = this.agora + POCAO_RECARGA;
    this.curar(p, Math.round(p.s.vidaMax * POCAO_CURA));
  }

  curar(p: PlayerData, v: number) {
    const antes = p.s.vida;
    p.s.vida = Math.min(p.s.vidaMax, p.s.vida + v);
    if (p.s.vida > antes) this.fx.push({ t: 'dano', x: p.s.x, y: p.s.y - 30, v: p.s.vida - antes, cura: true });
  }

  mover(pid: string, x: number, y: number) {
    const p = this.players.get(pid);
    if (!p || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const l = Math.hypot(x, y);
    p.input = l > 1 ? { x: x / l, y: y / l } : { x, y };
  }

  aplicarStatus(p: PlayerData, tipo: StatusTipo, dur: number) {
    p.t[tipo] = Math.max(p.t[tipo], this.agora + dur);
  }

  // ------------------------------------------------------------------ etapas
  iniciarPartida(): string | null {
    const conectados = [...this.players.values()].filter(p => p.s.conectado);
    if (this.etapa !== 'lobby') return 'A partida já está em andamento.';
    const castelo = this.config.modo === 'castelo';
    if (conectados.length < (castelo ? 1 : 2)) return castelo ? 'Precisa de pelo menos 1 jogador.' : 'Precisa de pelo menos 2 jogadores.';
    this.seedPartida = Math.floor(this.rng() * 1e9);
    // sorteia quais temas entram nesta partida, mantendo a ordem de dificuldade
    const temas = TEMAS.map((_, i) => i);
    while (temas.length > this.numFases) temas.splice(Math.floor(this.rng() * temas.length), 1);
    this.temasPartida = temas;
    for (const p of this.players.values()) {
      p.mochila = []; p.equip = {}; p.pergunta = null; p.t = timersZerados(); p.ultimaPergunta = -99;
      p.atacando = false; p.mira = null; p.s.pronto = false;
      this.resetarPoderes(p);
      Object.assign(p.s, { moedas: 0, pocoes: 1, superCarga: 0, acertos: 0, monstros: 0, pvp: 0, fantasma: false, vivo: true });
      p.baralho = new BaralhoPerguntas(this.banco, p.s.nivel as Nivel, this.rng);
      this.recalcular(p, true);
      this.enviarInventario(p);
    }
    this.state.vencedor = '';
    this.state.podio = '';
    if (castelo) {
      // os bots são só da Arena
      removerBots(this);
      if (![...this.players.values()].some(p => p.s.conectado)) return 'Precisa de pelo menos 1 jogador.';
      this.limparMundo();
      this.state.obstaculos.clear();
      this.castelo = new Castelo(this);
      this.castelo.iniciar();
      return null;
    }
    this.castelo = null;
    this.state.modo = 'arena';
    this.iniciarFase(1);
    return null;
  }

  /** Fim do modo Castelo: pódio com a lista do time. */
  iniciarPodioCastelo(dados: unknown) {
    this.state.etapa = 'podio';
    this.state.vencedor = '';
    this.state.podio = JSON.stringify(dados);
    this.projs.clear(); this.state.projs.clear();
    for (const p of this.players.values()) { p.s.pronto = false; p.pergunta = null; }
    this.definirTempo(this.tempos.podio);
  }

  limparMundo() {
    this.monsters.clear(); this.state.monsters.clear();
    this.projs.clear(); this.state.projs.clear();
    this.areas.clear(); this.state.areas.clear();
    this.state.loots.clear(); this.lootItens.clear();
    this.state.chests.clear();
    this.state.orbes.clear();
    this.filaBaus = [];
    this.muralhas = [];
    this.state.emChefe = false;
    this.state.chefe = '';
    this.state.chefeNome = '';
  }

  private carregarMapa(tema: number) {
    const seed = this.seedPartida + tema * 7919;
    const mapa = gerarMapa(tema, seed, this.nivel);
    this.state.tema = tema;
    this.state.mapaSeed = seed;
    this.state.mapaW = mapa.w;
    this.state.mapaH = mapa.h;
    this.state.obstaculos.clear();
    for (const o of mapa.obstaculos) this.state.obstaculos.push(o);
  }

  private posicionarJogadores(raio: number) {
    const lista = [...this.players.values()];
    lista.forEach((p, i) => {
      const a = (i / Math.max(1, lista.length)) * Math.PI * 2;
      p.s.x = this.state.mapaW / 2 + Math.cos(a) * raio;
      p.s.y = this.state.mapaH / 2 + Math.sin(a) * raio;
      resolverColisao(p.s, RAIO_JOGADOR, this.obstaculos, this.state.mapaW, this.state.mapaH);
    });
  }

  private reviverTodos() {
    for (const p of this.players.values()) {
      p.s.vivo = true; p.s.fantasma = false; p.s.respawn = 0;
      p.s.vida = p.s.vidaMax;
      const t = timersZerados();
      t.cd0 = p.t.cd0; t.cd1 = p.t.cd1;
      p.t = t;
    }
  }

  iniciarFase(n: number) {
    this.state.etapa = 'fase';
    this.state.fase = n;
    this.limparMundo();
    this.carregarMapa(this.temasPartida[n - 1] ?? (n - 1) % TEMAS.length);
    this.reviverTodos();
    this.posicionarJogadores(90);
    for (let i = 0; i < BAUS_POR_FASE; i++) this.criarBau();
    // Tomos de Poder espalhados pelo mapa
    const centro = { x: this.state.mapaW / 2, y: this.state.mapaH / 2 };
    for (let i = 0; i < 2; i++) {
      const pos = pontoLivre(this.rng, this.state.mapaW, this.state.mapaH, this.obstaculos, 24, [centro, ...this.state.chests.values()], 400);
      this.soltarPoder(pos.x, pos.y, this.sortearPoder(), '');
    }
    spawnInicial(this);
    this.definirTempo(this.tempos.fase);
  }

  /** Coloca um baú num lugar livre, longe do centro, dos outros baús e dos heróis. */
  private criarBau() {
    const centro = { x: this.state.mapaW / 2, y: this.state.mapaH / 2 };
    const longe = [centro, ...this.state.chests.values(), ...[...this.players.values()].map(p => p.s)];
    const pos = pontoLivre(this.rng, this.state.mapaW, this.state.mapaH, this.obstaculos, 30, longe, 380);
    const c = new ChestState();
    c.id = this.id('c'); c.x = Math.round(pos.x); c.y = Math.round(pos.y);
    this.state.chests.set(c.id, c);
  }

  /** Baús abertos reaparecem em outro lugar depois de alguns segundos. */
  private regenerarBaus() {
    if (!this.filaBaus.length || this.state.emChefe) return;
    const prontos = this.filaBaus.filter(t => this.agora >= t);
    if (!prontos.length) return;
    this.filaBaus = this.filaBaus.filter(t => this.agora < t);
    for (let i = 0; i < prontos.length && this.state.chests.size < BAUS_POR_FASE; i++) this.criarBau();
  }

  // ------------------------------------------------------------------ chefão
  iniciarChefe() {
    this.state.emChefe = true;
    for (const m of this.monsters.values()) this.fx.push({ t: 'queda', x: m.s.x, y: m.s.y });
    this.monsters.clear(); this.state.monsters.clear();
    this.projs.clear(); this.state.projs.clear();
    const jogadores = [...this.players.values()].filter(p => p.s.conectado).length;
    const chefe = criarChefe(this, jogadores);
    this.state.chefe = chefe.s.id;
    this.state.chefeNome = chefe.def.nome;
    // reúne todos os heróis em volta do chefão
    const antes = [...this.players.values()].map(p => ({ p, x: p.s.x, y: p.s.y }));
    this.posicionarJogadores(240);
    for (const { p, x, y } of antes) {
      if (p.s.vivo) this.fx.push({ t: 'teleporte', x1: x, y1: y, x2: p.s.x, y2: p.s.y, cor: 0xffc21a });
      p.t.invul = Math.max(p.t.invul, this.agora + 2);
    }
    this.fx.push({ t: 'banner', texto: `👑 ${chefe.def.nome}`, sub: 'Todos juntos! Quem ajudar ganha um item especial' });
    this.definirTempo(this.tempos.chefe);
  }

  chefeDerrotado(m: { s: { vidaMax: number; x: number; y: number }; def: { nome: string }; chefe?: { ajuda: Map<string, number> } }) {
    const minimo = Math.max(1, m.s.vidaMax * CHEFE_AJUDA_MIN);
    const chanceLendario = this.fase / this.numFases;
    for (const p of this.players.values()) {
      const ajuda = m.chefe?.ajuda.get(p.s.id) ?? 0;
      if (ajuda < minimo) {
        this.aviso(p.s.id, 'O chefão caiu, mas você não ajudou desta vez. Na próxima, lute junto! 💪', 'ruim');
        continue;
      }
      const item = this.novoItem(this.rng() < chanceLendario ? 'lendario' : 'epico');
      if (!this.darItem(p, item)) this.soltarLoot(p.s.x, p.s.y, item, p.s.id);
      this.soltarPoder(p.s.x + 30, p.s.y + 30, this.sortearPoder(p), p.s.id);
      const moedas = Math.round(8 * this.nivel);
      p.s.moedas += moedas;
      this.darCarga(p, 1, false);
      this.aviso(p.s.id, `Você ajudou a vencer o chefão! Ganhou ${item.icone} ${item.nome} e 🪙 ${moedas}`, 'bom');
      this.fx.push({ t: 'levelup', x: p.s.x, y: p.s.y - 40, texto: `${item.icone} ${item.nome}` });
    }
    // os ajudantes do chefão fogem
    for (const x of this.monsters.values()) this.fx.push({ t: 'queda', x: x.s.x, y: x.s.y });
    this.monsters.clear(); this.state.monsters.clear();
    this.projs.clear(); this.state.projs.clear();
    this.fx.push({ t: 'explosao', x: m.s.x, y: m.s.y, r: 160, cor: 0xffc21a });
    this.fx.push({ t: 'banner', texto: '🏆 Chefão derrotado!', sub: 'Quem ajudou ganhou um item especial' });
    this.state.chefe = '';
    this.definirTempo(5);
  }

  private chefeFugiu() {
    const id = this.state.chefe;
    const m = this.monsters.get(id);
    if (m) this.fx.push({ t: 'queda', x: m.s.x, y: m.s.y });
    this.monsters.clear(); this.state.monsters.clear();
    this.projs.clear(); this.state.projs.clear();
    this.state.chefe = '';
    this.fx.push({ t: 'banner', texto: '💨 O chefão fugiu!', sub: 'Ninguém ganhou o prêmio desta vez' });
    for (const p of this.players.values()) this.aviso(p.s.id, 'O tempo acabou e o chefão fugiu! 💨', 'ruim');
    this.definirTempo(3);
  }

  private proximaEtapa() {
    if (this.fase < this.numFases) this.iniciarFase(this.fase + 1);
    else this.iniciarLoja();
  }

  iniciarLoja() {
    this.state.etapa = 'loja';
    this.monsters.clear(); this.state.monsters.clear();
    this.projs.clear(); this.state.projs.clear();
    this.areas.clear(); this.state.areas.clear();
    this.definirTempo(this.tempos.loja);
    for (const p of this.players.values()) this.aviso(p.s.id, 'Hora da Loja! Equipe seus itens e compre poções 🧪', 'bom');
  }

  iniciarArena() {
    this.state.etapa = 'arena';
    this.state.fase = this.numFases + 1;
    this.limparMundo();
    this.carregarMapa(TEMAS.length);
    for (const p of this.players.values()) {
      if (p.pergunta && p.pergunta.origem !== 'super') this.responder(p.s.id, null);
    }
    this.reviverTodos();
    this.posicionarJogadores(520);
    this.state.zonaX = this.state.mapaW / 2;
    this.state.zonaY = this.state.mapaH / 2;
    this.state.zonaR = this.zonaInicial();
    this.inicioArena = this.agora;
    this.proxOrbe = this.agora + 3;
    this.definirTempo(this.tempos.arenaZonaInicio);
  }

  private zonaInicial() { return Math.hypot(this.state.mapaW, this.state.mapaH) / 2; }

  iniciarPodio(vencedorId: string) {
    this.state.etapa = 'podio';
    this.state.vencedor = vencedorId;
    const lista = [...this.players.values()].map(p => p.s);
    const melhor = (k: 'acertos' | 'monstros' | 'colecao') => {
      const top = [...lista].sort((a, b) => b[k] - a[k])[0];
      return top && top[k] > 0 ? { id: top.id, nome: top.nome, valor: top[k] } : null;
    };
    const v = this.state.players.get(vencedorId);
    this.state.podio = JSON.stringify({
      campeao: v ? { id: v.id, nome: v.nome, classe: v.classe } : null,
      acertos: melhor('acertos'),
      monstros: melhor('monstros'),
      colecao: melhor('colecao'),
    });
    this.projs.clear(); this.state.projs.clear();
    this.areas.clear(); this.state.areas.clear();
    for (const p of this.players.values()) { p.s.pronto = false; p.atacando = false; }
    this.definirTempo(this.tempos.podio);
  }

  /** Jogador quer voltar ao menu: quando todos os conectados pedirem, volta para a sala. */
  voltarMenu(pid: string) {
    const p = this.players.get(pid);
    if (!p || this.etapa !== 'podio') return;
    p.s.pronto = true;
    const conectados = [...this.players.values()].filter(q => q.s.conectado);
    if (conectados.every(q => q.s.pronto)) this.voltarLobby();
  }

  /** Começa/para o ataque básico. Sem direção = mira automática. */
  atacar(pid: string, ativo: boolean, dx?: number, dy?: number) {
    const p = this.players.get(pid);
    if (!p) return;
    p.atacando = !!ativo;
    const l = Math.hypot(Number(dx) || 0, Number(dy) || 0);
    p.mira = ativo && l > 0.01 ? { x: Number(dx) / l, y: Number(dy) / l } : null;
  }

  voltarLobby() {
    this.state.etapa = 'lobby';
    this.state.fase = 0;
    this.state.pausado = false;
    this.limparMundo();
    this.state.obstaculos.clear();
    this.state.tema = 0;
    this.state.zonaR = 0;
    this.state.tempo = 0;
    this.castelo = null;
    this.state.removidos.clear();
    this.state.habilidades = '';
    this.state.modo = this.config.modo;
    this.state.mapaW = 2400; this.state.mapaH = 1600;
    for (const p of this.players.values()) {
      p.pergunta = null;
      p.atacando = false; p.mira = null; p.s.pronto = false;
      p.s.vivo = true; p.s.fantasma = false;
      p.s.x = this.state.mapaW / 2; p.s.y = this.state.mapaH / 2;
    }
  }

  private definirTempo(s: number) {
    this.fimEtapa = this.agora + s;
    this.state.tempo = Math.ceil(s);
  }

  // ------------------------------------------------------------------ loop
  tick(dt: number) {
    if (this.state.pausado || this.etapa === 'lobby') return;
    this.agora += dt;
    this.state.tempo = Math.max(0, Math.ceil(this.fimEtapa - this.agora));

    if (this.etapa === 'podio') {
      if (this.agora >= this.fimEtapa) this.voltarLobby();
      return;
    }
    if (this.etapa === 'castelo') {
      for (const p of this.players.values()) if (p.pergunta && this.agora > p.pergunta.expira) this.responder(p.s.id, null);
      this.castelo?.tick(dt);
      this.atualizarEfeitos();
      return;
    }

    atualizarBots(this);
    this.atualizarJogadores(dt);
    if (this.etapa === 'fase') {
      atualizarMonstros(this, dt);
      const chefe = this.state.chefe ? this.monsters.get(this.state.chefe) : undefined;
      if (chefe) atualizarChefe(this, chefe, dt);
      this.coletas();
      this.regenerarBaus();
    }
    if (this.etapa === 'fase' || this.etapa === 'arena') {
      atualizarProjeteis(this, dt);
      atualizarAreas(this);
    }
    if (this.etapa === 'arena') this.atualizarArena(dt);
    this.expirarMuralhas();
    this.atualizarEfeitos();

    if (this.etapa === 'fase' && this.agora >= this.fimEtapa) {
      if (!this.state.emChefe) this.iniciarChefe();
      else if (this.state.chefe) this.chefeFugiu();
      else this.proximaEtapa();
    } else if (this.etapa === 'loja' && this.agora >= this.fimEtapa) {
      this.iniciarArena();
    }
  }

  private atualizarJogadores(dt: number) {
    const { mapaW: w, mapaH: h } = this.state;
    for (const p of this.players.values()) {
      const s = p.s;
      if (p.pergunta && this.agora > p.pergunta.expira) this.responder(s.id, null);

      if (!s.vivo) {
        if (s.fantasma) {
          s.x = Math.max(0, Math.min(w, s.x + p.input.x * 260 * dt));
          s.y = Math.max(0, Math.min(h, s.y + p.input.y * 260 * dt));
        } else if (this.agora >= s.respawn) {
          s.vivo = true;
          s.vida = s.vidaMax;
          s.x = w / 2; s.y = h / 2;
          if (this.state.emChefe) {
            // volta para perto da luta, mas não em cima do chefão
            const a = this.rng() * Math.PI * 2;
            s.x += Math.cos(a) * 300; s.y += Math.sin(a) * 300;
          }
          p.t.invul = this.agora + 2;
          resolverColisao(s, RAIO_JOGADOR, this.obstaculos, w, h);
        }
        continue;
      }

      const parado = !s.conectado || this.protegido(p) || this.agora < p.t.congelado || this.agora < p.t.preso;
      if (!parado && (p.input.x || p.input.y)) {
        let v = p.stats.velocidade;
        if (this.agora < p.t.lento) v *= 0.5;
        if (this.agora < p.t.rapidez) v *= 1.3;
        s.x += p.input.x * v * dt;
        s.y += p.input.y * v * dt;
        const [dx, dy] = normalizar(p.input.x, p.input.y);
        s.dirX = Math.round(dx * 100) / 100;
        s.dirY = Math.round(dy * 100) / 100;
      }
      resolverColisao(s, RAIO_JOGADOR, this.obstaculos, w, h);
      s.cd0 = Math.max(0, Math.round((p.t.cd0 - this.agora) * 10) / 10);
      s.cd1 = Math.max(0, Math.round((p.t.cd1 - this.agora) * 10) / 10);

      if ((this.etapa === 'fase' || this.etapa === 'arena') && s.conectado && !this.protegido(p)) ataqueBasico(this, p);
    }
  }

  private coletas() {
    for (const p of this.players.values()) {
      if (!p.s.vivo) continue;
      for (const [id, l] of this.state.loots) {
        if (dist(p.s.x, p.s.y, l.x, l.y) > RAIO_JOGADOR + 18) continue;
        const info = this.lootItens.get(id);
        if (!info) continue;
        if (l.dono && l.dono !== p.s.id && this.agora < info.donoAte) continue;
        if (info.poder) {
          this.state.loots.delete(id);
          this.lootItens.delete(id);
          this.darPoder(p, info.poder);
          continue;
        }
        if (!info.item) continue;
        if (this.darItem(p, info.item)) {
          this.state.loots.delete(id);
          this.lootItens.delete(id);
          this.fx.push({ t: 'levelup', x: p.s.x, y: p.s.y - 40, texto: `${info.item.icone} ${info.item.nome}` });
        } else if (this.agora - p.ultimoAvisoMochila > 4) {
          p.ultimoAvisoMochila = this.agora;
          this.aviso(p.s.id, 'Mochila cheia! Descarte algum item 🎒', 'ruim');
        }
      }
      if (!p.pergunta) {
        for (const [id, c] of this.state.chests) {
          if (dist(p.s.x, p.s.y, c.x, c.y) < RAIO_JOGADOR + 26) {
            this.state.chests.delete(id);
            this.filaBaus.push(this.agora + BAU_RESPAWN_S);
            this.fx.push({ t: 'bau', x: c.x, y: c.y });
            this.abrirPergunta(p, 'bau');
            break;
          }
        }
      }
    }
  }

  /** Orbes de energia aparecem dentro da zona e carregam o Superpoder. */
  private atualizarOrbes() {
    const st = this.state;
    if (this.agora >= this.proxOrbe && st.orbes.size < ORBE_MAX) {
      this.proxOrbe = this.agora + ORBE_INTERVALO_S;
      const raio = Math.max(80, st.zonaR * 0.7);
      for (let i = 0; i < 30; i++) {
        const ang = this.rng() * Math.PI * 2, d = Math.sqrt(this.rng()) * raio;
        const x = Math.max(40, Math.min(st.mapaW - 40, st.zonaX + Math.cos(ang) * d));
        const y = Math.max(40, Math.min(st.mapaH - 40, st.zonaY + Math.sin(ang) * d));
        if (colide(x, y, 26, this.obstaculos)) continue;
        const o = new OrbState();
        o.id = this.id('orb'); o.x = Math.round(x); o.y = Math.round(y);
        st.orbes.set(o.id, o);
        break;
      }
    }
    for (const [id, o] of st.orbes) {
      for (const p of this.players.values()) {
        if (!p.s.vivo || p.s.superCarga >= 3 || dist(p.s.x, p.s.y, o.x, o.y) > RAIO_JOGADOR + 24) continue;
        st.orbes.delete(id);
        this.darCarga(p, ORBE_CARGA);
        this.fx.push({ t: 'orbe', x: o.x, y: o.y });
        this.fx.push({ t: 'levelup', x: p.s.x, y: p.s.y - 40, texto: '+⚡ Energia' });
        break;
      }
    }
  }

  private atualizarArena(dt: number) {
    this.atualizarOrbes();
    const decorrido = this.agora - this.inicioArena;
    if (decorrido >= this.tempos.arenaZonaInicio) {
      const prog = Math.min(1, (decorrido - this.tempos.arenaZonaInicio) / this.tempos.arenaZonaDuracao);
      this.state.zonaR = Math.round(this.zonaInicial() * (1 - prog));
    }
    const vivos: PlayerData[] = [];
    const anteriores = new Map<string, number>();
    for (const p of this.players.values()) {
      if (!p.s.vivo) continue;
      anteriores.set(p.s.id, p.vidaPctAnterior);
      if (dist(p.s.x, p.s.y, this.state.zonaX, this.state.zonaY) > this.state.zonaR) {
        p.s.vida -= p.s.vidaMax * ZONA_DANO_POR_S * dt;
        if (p.s.vida <= 0) this.derrotarJogador(p, null);
      }
      if (p.s.vivo) vivos.push(p);
    }
    for (const p of this.players.values()) p.vidaPctAnterior = p.s.vivo ? p.s.vida / p.s.vidaMax : 0;

    if (vivos.length === 1) this.iniciarPodio(vivos[0].s.id);
    else if (vivos.length === 0) {
      // empate: maior vida % no tick anterior, depois mais acertos
      const candidatos = [...anteriores.keys()].map(id => this.players.get(id)!).filter(Boolean);
      const lista = candidatos.length ? candidatos : [...this.players.values()];
      lista.sort((a, b) => (anteriores.get(b.s.id) ?? 0) - (anteriores.get(a.s.id) ?? 0) || b.s.acertos - a.s.acertos);
      this.iniciarPodio(lista[0]?.s.id ?? '');
    }
  }

  /** Chamado quando a vida de um jogador chega a zero. */
  derrotarJogador(p: PlayerData, atacante: PlayerData | null) {
    p.s.vida = 0;
    p.s.vivo = false;
    p.input = { x: 0, y: 0 };
    this.fx.push({ t: 'queda', x: p.s.x, y: p.s.y });
    if (this.etapa === 'arena') {
      p.s.fantasma = true;
      if (atacante && atacante !== p) atacante.s.pvp++;
      if (p.pergunta) p.pergunta = null;
      this.aviso(p.s.id, 'Você virou um fantasminha 👻. Assista e torça!', 'info');
    } else {
      p.s.respawn = this.agora + RESPAWN_S;
    }
  }

  private atualizarEfeitos() {
    const a = this.agora;
    for (const p of this.players.values()) {
      const t = p.t;
      const ef: string[] = [];
      if (a < t.escudo) ef.push('escudo');
      if (a < t.invis) ef.push('invis');
      if (a < t.urso) ef.push('urso');
      if (a < t.clones) ef.push('clones');
      if (a < t.lento) ef.push('lento');
      if (a < t.congelado) ef.push('congelado');
      if (a < t.preso) ef.push('preso');
      if (a < t.invul) ef.push('invul');
      if (this.protegido(p) || (!p.s.conectado && this.etapa !== 'arena')) ef.push('protegido');
      const str = ef.join(',');
      if (p.s.efeitos !== str) p.s.efeitos = str;
    }
    for (const m of this.monsters.values()) {
      const ef: string[] = [];
      if (a < m.t.lento) ef.push('lento');
      if (a < m.t.congelado) ef.push('congelado');
      if (a < m.t.preso) ef.push('preso');
      const str = ef.join(',');
      if (m.s.efeitos !== str) m.s.efeitos = str;
    }
  }

  private expirarMuralhas() {
    const vencidas = this.muralhas.filter(m => this.agora >= m.fim);
    if (!vencidas.length) return;
    this.muralhas = this.muralhas.filter(m => this.agora < m.fim);
    const ids = new Set(vencidas.flatMap(m => m.ids));
    for (let i = this.state.obstaculos.length - 1; i >= 0; i--) {
      if (ids.has(this.state.obstaculos[i].id)) this.state.obstaculos.splice(i, 1);
    }
  }

  poder(pid: string, slot: 0 | 1 | 2, mira?: { dx: number; dy: number; dist: number }) {
    const p = this.players.get(pid);
    if (!p) return;
    usarPoder(this, p, slot, mira);
  }

  pausar(): boolean {
    if (this.etapa === 'lobby') return false;
    this.state.pausado = !this.state.pausado;
    return true;
  }
}

function limparNome(n?: string): string {
  return (n ?? '').replace(/[<>]/g, '').trim().slice(0, 12);
}
