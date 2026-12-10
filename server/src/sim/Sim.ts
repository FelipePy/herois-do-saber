import {
  BAUS_POR_FASE, BaralhoPerguntas, CINTO_MAX, CLASSES, CLASS_IDS, CORES_JOGADOR, MOCHILA_MAX, MOSTRA_RESPOSTA_S, NUM_FASES,
  PERGUNTA_INTERVALO_S, PERGUNTA_TEMPO_S, POCAO_CURA, POCAO_RECARGA, PONTOS_RARIDADE, PRECO, RAIO_JOGADOR, RESPAWN_S,
  TEMAS, TEMPOS_NORMAL, TEMPOS_RAPIDO, ZONA_DANO_POR_S, calcularStats, gerarItem, mulberry32, semResposta,
  type ClassDef, type ClassId, type Equipamento, type EspecialId, type Etapa, type FxMsg, type InventarioMsg, type ItemData,
  type Nivel, type OrigemPergunta, type PerguntaMsg, type Question, type ResultadoMsg, type Rng, type Slot, type Stats,
  type Tempos, type StatusTipo, type AvisoMsg,
} from '@rpg/shared';
import { ChestState, GameState, LootState, PlayerState } from '../schema';
import { gerarMapa, normalizar, pontoLivre, resolverColisao, dist } from './world';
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

  constructor(public banco: Question[], public cb: SimCallbacks, opts: { rapido?: boolean; seed?: number; tempos?: Partial<Tempos> } = {}) {
    this.rng = mulberry32(opts.seed ?? Date.now());
    this.tempos = { ...(opts.rapido ? TEMPOS_RAPIDO : TEMPOS_NORMAL), ...opts.tempos };
    this.state.rapido = !!opts.rapido;
  }

  id(prefixo: string) { return `${prefixo}${++this.proxId}`; }
  get etapa() { return this.state.etapa as Etapa; }
  get fase() { return this.state.fase; }
  get obstaculos() { return this.state.obstaculos; }
  aviso(pid: string, texto: string, tipo: AvisoMsg['tipo'] = 'info') { this.cb.enviar(pid, 'aviso', { texto, tipo } satisfies AvisoMsg); }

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
    };
    this.players.set(pid, p);
    this.state.players.set(pid, s);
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
    if (o.classe && CLASS_IDS.includes(o.classe)) { p.s.classe = o.classe; p.classe = CLASSES[o.classe]; this.recalcular(p, true); }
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

  recalcular(p: PlayerData, cheio = false) {
    const pct = p.s.vidaMax > 0 ? p.s.vida / p.s.vidaMax : 1;
    p.stats = calcularStats(p.s.classe as ClassId, p.equip);
    p.s.vidaMax = p.stats.vida;
    p.s.vida = cheio ? p.stats.vida : Math.max(1, Math.round(p.stats.vida * pct));
    p.s.vel = Math.round(p.stats.velocidade);
    p.especiais = new Set(Object.values(p.equip).flatMap(i => (i?.especial ? [i.especial] : [])));
    p.s.colecao = [...p.mochila, ...Object.values(p.equip)].reduce((t, i) => t + (i ? PONTOS_RARIDADE[i.raridade] : 0), 0);
    p.s.cdMax0 = p.classe.poderes[0].recarga * (1 - p.stats.recarga);
    p.s.cdMax1 = p.classe.poderes[1].recarga * (1 - p.stats.recarga);
  }

  enviarInventario(p: PlayerData) {
    this.cb.enviar(p.s.id, 'inventario', { mochila: p.mochila, equip: p.equip } satisfies InventarioMsg);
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
  lootItens = new Map<string, { item: ItemData; donoAte: number }>();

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
    if (origem === 'super') {
      if (acertou) {
        p.s.superCarga = Math.min(3, p.s.superCarga + 1);
        recompensa = p.s.superCarga >= 3 ? 'SUPERPODER CARREGADO! ⚡⚡⚡' : `Superpoder +1 (${p.s.superCarga}/3)`;
      } else recompensa = 'Não foi dessa vez. Tente outra!';
    } else {
      const minimo = acertou ? (origem === 'bau' ? 'epico' : 'raro') : 'comum';
      const item = acertou ? gerarItem(Math.max(1, this.fase), this.rng, minimo) : { ...gerarItem(Math.max(1, this.fase), this.rng), raridade: 'comum' as const };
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
    if (conectados.length < 2) return 'Precisa de pelo menos 2 jogadores.';
    this.seedPartida = Math.floor(this.rng() * 1e9);
    for (const p of this.players.values()) {
      p.mochila = []; p.equip = {}; p.pergunta = null; p.t = timersZerados(); p.ultimaPergunta = -99;
      Object.assign(p.s, { moedas: 0, pocoes: 1, superCarga: 0, acertos: 0, monstros: 0, pvp: 0, fantasma: false, vivo: true });
      p.baralho = new BaralhoPerguntas(this.banco, p.s.nivel as Nivel, this.rng);
      this.recalcular(p, true);
      this.enviarInventario(p);
    }
    this.state.vencedor = '';
    this.state.podio = '';
    this.iniciarFase(1);
    return null;
  }

  private limparMundo() {
    this.monsters.clear(); this.state.monsters.clear();
    this.projs.clear(); this.state.projs.clear();
    this.areas.clear(); this.state.areas.clear();
    this.state.loots.clear(); this.lootItens.clear();
    this.state.chests.clear();
    this.muralhas = [];
  }

  private carregarMapa(tema: number) {
    const seed = this.seedPartida + tema * 7919;
    const mapa = gerarMapa(tema, seed);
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
    this.carregarMapa(n - 1);
    this.reviverTodos();
    this.posicionarJogadores(90);
    const centro = { x: this.state.mapaW / 2, y: this.state.mapaH / 2 };
    for (let i = 0; i < BAUS_POR_FASE; i++) {
      const pos = pontoLivre(this.rng, this.state.mapaW, this.state.mapaH, this.obstaculos, 30, [centro, ...this.state.chests.values()], 450);
      const c = new ChestState();
      c.id = this.id('c'); c.x = Math.round(pos.x); c.y = Math.round(pos.y);
      this.state.chests.set(c.id, c);
    }
    spawnInicial(this);
    this.definirTempo(this.tempos.fase);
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
    this.state.fase = NUM_FASES + 1;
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
    this.definirTempo(this.tempos.podio);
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
    for (const p of this.players.values()) {
      p.pergunta = null;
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

    this.atualizarJogadores(dt);
    if (this.etapa === 'fase') {
      atualizarMonstros(this, dt);
      this.coletas();
    }
    if (this.etapa === 'fase' || this.etapa === 'arena') {
      atualizarProjeteis(this, dt);
      atualizarAreas(this);
    }
    if (this.etapa === 'arena') this.atualizarArena(dt);
    this.expirarMuralhas();
    this.atualizarEfeitos();

    if (this.etapa === 'fase' && this.agora >= this.fimEtapa) {
      if (this.fase < NUM_FASES) this.iniciarFase(this.fase + 1);
      else this.iniciarLoja();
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
            this.abrirPergunta(p, 'bau');
            break;
          }
        }
      }
    }
  }

  private atualizarArena(dt: number) {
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

  poder(pid: string, slot: 0 | 1 | 2) {
    const p = this.players.get(pid);
    if (!p) return;
    usarPoder(this, p, slot);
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
