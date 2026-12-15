import {
  FASES_CASTELO, faseSecretaDe, monstroDa, CLASSE_CASTELO, LOJA_CASTELO, MOEDAS_TESOURO, ULTIMATE, vidasIniciais, HABILIDADES, HAB_DO_TILE, NUM_FASES_CASTELO, PORTAO_ABERTO_S, SALA_H, SALA_W, SOLIDOS, TILE,
  chaveSegredo, chaveTile, montarCastelo, moverCorpo, salaDoTile, tileAtual,
  type ClasseCastelo, type ClassId, type TiroCastelo, type Habilidade, type ItemLoja, type NivelCastelo, type OrigemPergunta, type PlatMsg, type PlatServMsg,
} from '@rpg/shared';
import { MonsterState, ProjState } from '../schema';
import type { PlayerData, Sim } from './Sim';
import { dist } from './world';
import { atualizarChefeCastelo, novoEstadoChefe, type EstadoChefe } from './chefeCastelo';

/** andarilho, voador, atirador, saltador (pula atrás do herói), espinhento (não dá para pisar) e chefão */
export type TipoInimigo = 'w' | 'f' | 't' | 'j' | 'e' | 'K';
export interface Inimigo {
  s: MonsterState; tipo: TipoInimigo; dir: 1 | -1; baseX: number; baseY: number; prox: number;
  /** congelado/atordoado até */
  congeladoAte: number;
  /** só o chefão: física e ataques */
  vx: number; vy: number; chao: boolean;
  chefe?: EstadoChefe;
}
export interface Tiro {
  s: ProjState; vx: number; vy: number; restante: number; doJogador: boolean; dono: string;
  dano: number; perfura?: boolean; explode?: number; congela?: number; atingidos: Set<string>;
  /** cai com gravidade (pedras, estalactites) */
  gravidade?: number;
  /** gira em volta de um monstro e depois sai voando para fora */
  orbita?: { centro: MonsterState; ang: number; r: number; vang: number; solta: number; vel: number };
  /** persegue um herói até `ate` */
  segue?: { pid: string; ate: number; giro: number };
}

const VIDA_INIMIGO: Record<TipoInimigo, number> = { w: 3, f: 2, t: 4, j: 2, e: 5, K: 0 };
const RAIO_INIMIGO: Record<TipoInimigo, number> = { w: 14, f: 14, t: 16, j: 13, e: 15, K: 40 };
/** moedas do time quando termina uma fase secreta */
const MOEDAS_SECRETA = 30;

export function vidaChefeCastelo(jogadores: number, mult = 1) {
  return Math.round((30 + 15 * Math.max(1, jogadores)) * mult);
}

const classeDe = (p: PlayerData): ClasseCastelo => CLASSE_CASTELO[p.s.classe as ClassId] ?? CLASSE_CASTELO.mago;

/**
 * Simulação do modo Castelo (aventura de plataforma, várias fases).
 * Cada cliente cuida da física do próprio herói; aqui ficam inimigos, tiros, itens, vida e os especiais de cada classe.
 */
export class Castelo {
  nivel: NivelCastelo = montarCastelo(1);
  removidos = new Set<string>();
  inimigos = new Map<string, Inimigo>();
  tiros = new Map<string, Tiro>();
  checkpoints = new Map<string, { x: number; y: number }>();
  private invul = new Map<string, number>();
  private ultBasico = new Map<string, number>();
  private ultGolpe = new Map<string, number>();
  private ultAltar = new Map<string, number>();
  private pendente = new Map<string, { tipo: 'tesouro' | 'altar'; hab?: Habilidade; tx?: number; ty?: number }>();
  private ultBau = new Map<string, number>();
  /** compras de cada herói na loja (para os itens com limite) */
  private compras = new Map<string, Partial<Record<ItemLoja, number>>>();
  agendados: { em: number; f: () => void }[] = [];
  habilidades = new Set<Habilidade>();
  inicio = 0;
  chefeAtivo = false;
  private proximaEm = 0;
  /** fim de jogo (acabaram as vidas do time) */
  private derrotaEm = 0;
  /** posições antigas que chegam logo depois de trocar de fase são ignoradas */
  private ignorarPosAte = 0;

  constructor(readonly sim: Sim) {}

  get st() { return this.sim.state; }
  enviar(pid: string, m: PlatServMsg) { this.sim.cb.enviar(pid, 'plat', m); }
  /** relógio da fase (s): o mesmo que os clientes usam para plataformas, serras e blocos que piscam */
  get relogio() { return this.sim.agora - this.inicioFase; }
  private inicioFase = 0;

  portaoAberto(tx: number, ty: number) { return this.relogio < (this.st.portoes.get(salaDoTile(tx, ty)) ?? -1); }
  solido = (tx: number, ty: number) => {
    const t = tileAtual(this.nivel, this.removidos, tx, ty);
    if (t === 'G') return !this.portaoAberto(tx, ty);
    return SOLIDOS.has(t);
  };
  vazada = (tx: number, ty: number) => tileAtual(this.nivel, this.removidos, tx, ty) === '-';

  /** Dá para ver de (x1,y1) até (x2,y2) sem parede no meio? (tábuas vazadas não tapam a vista) */
  visivel(x1: number, y1: number, x2: number, y2: number) {
    const d = Math.hypot(x2 - x1, y2 - y1), n = Math.ceil(d / 12);
    for (let i = 1; i < n; i++) {
      const x = x1 + ((x2 - x1) * i) / n, y = y1 + ((y2 - y1) * i) / n;
      if (this.solido(Math.floor(x / TILE), Math.floor(y / TILE))) return false;
    }
    return true;
  }

  iniciar() {
    const st = this.st;
    st.etapa = 'castelo';
    st.modo = 'castelo';
    // o telão pode liberar habilidades e fases desde o começo (opções da partida)
    const cfg = this.sim.config;
    this.habilidades = new Set((cfg.habilidadesIniciais ?? []).filter(h => h in HABILIDADES) as Habilidade[]);
    st.habilidades = [...this.habilidades].join(',');
    st.vidasTime = vidasIniciais([...this.sim.players.values()].filter(p => p.s.conectado).length);
    st.faseMax = Math.max(1, Math.min(NUM_FASES_CASTELO, Math.round(cfg.fasesLiberadas ?? 1)));
    st.concluidas = ''; st.segredos = ''; st.secretas = ''; st.mapaAberto = false;
    this.inicio = this.sim.agora;
    for (const p of this.sim.players.values()) {
      p.s.vidaMax = classeDe(p).coracoes;
      p.s.vida = p.s.vidaMax;
      p.s.moedas = 0;
      p.s.coroa = false;
      p.s.superCarga = 0;
      p.s.cdMax0 = classeDe(p).especial.recarga;
      p.s.cdMax1 = classeDe(p).magia.recarga;
    }
    this.carregarFase(1);
    // com mais de uma fase liberada, o telão escolhe por onde começar
    if (st.faseMax > 1) this.abrirMapa();
  }

  /** Monta a fase `n` do zero (moedas, corações e habilidades continuam). */
  carregarFase(n: number) {
    const st = this.st;
    st.mapaAberto = false;
    this.inicioFase = this.sim.agora;
    st.portoes.clear();
    this.nivel = montarCastelo(n);
    st.fase = this.nivel.numero;
    st.numFases = NUM_FASES_CASTELO;
    st.mapaW = this.nivel.w * TILE;
    st.mapaH = this.nivel.h * TILE;
    st.chefeNome = this.nivel.fase.secreta ? '' : this.nivel.fase.chefe.nome;
    st.chefe = '';
    this.removidos.clear(); st.removidos.clear();
    this.inimigos.clear(); st.monsters.clear();
    this.tiros.clear(); st.projs.clear();
    this.agendados = [];
    this.chefeAtivo = false;
    this.proximaEm = 0;
    this.ignorarPosAte = this.sim.agora + 0.6;
    let i = 0;
    for (const p of this.sim.players.values()) {
      p.s.vivo = true;
      p.s.vida = p.s.vidaMax;
      p.s.x = this.nivel.inicio.x + (i++ % 4) * 26;
      p.s.y = this.nivel.inicio.y;
      p.s.anim = 'parado';
      p.pergunta = null;
      this.checkpoints.set(p.s.id, { ...this.nivel.inicio });
      if (n > 1) this.invul.set(p.s.id, this.sim.agora + 2);
      this.enviar(p.s.id, { t: 'ir', x: p.s.x, y: p.s.y, fase: this.nivel.numero });
    }
    for (const c of this.nivel.coisas) if ('wftjeK'.includes(c.tipo)) this.criarInimigo(c.tipo as TipoInimigo, c.tx, c.ty);
    const jaFeita = this.concluidas().has(n);
    if (this.nivel.fase.secreta) { this.sim.fx.push({ t: 'banner', texto: `🌀 Fase secreta: ${this.nivel.fase.nome}`, sub: 'Juntem as moedas e achem o portal de saída!' }); return; }
    this.sim.fx.push({ t: 'banner', texto: `Fase ${n}: ${this.nivel.fase.nome}`, sub: jaFeita ? 'De volta! Procurem os baús secretos 💎 com as habilidades novas' : n === 1 ? 'Explore, ache os altares e derrote o chefão!' : 'Moedas, corações e habilidades continuam com vocês' });
  }

  // ------------------------------------------------------------------ mapa de fases
  concluidas() { return new Set(String(this.st.concluidas || '').split(',').filter(Boolean).map(Number)); }
  segredos() { return new Set(String(this.st.segredos || '').split(';').filter(Boolean)); }
  secretas() { return new Set(String(this.st.secretas || '').split(',').filter(Boolean).map(Number)); }

  /** Encostou num portal: na fase normal descobre a secreta (e volta para a lanterna); na secreta, termina a fase. */
  private portal(p: PlayerData) {
    const n = this.nivel.numero;
    if (this.nivel.fase.secreta) {
      if (this.proximaEm) return;
      if (!this.concluidas().has(n)) this.st.concluidas = [...this.concluidas(), n].sort((a, b) => a - b).join(',');
      for (const q of this.sim.players.values()) { q.s.moedas += MOEDAS_SECRETA; q.s.vida = q.s.vidaMax; }
      this.sim.fx.push({ t: 'banner', texto: `🌀 ${this.nivel.fase.nome} completa!`, sub: `${p.s.nome} achou a saída: +${MOEDAS_SECRETA} 🪙 para cada herói` });
      this.proximaEm = this.sim.agora + 3;
      return;
    }
    const secreta = faseSecretaDe(n);
    if (!secreta) return;
    if (!this.secretas().has(secreta)) {
      this.st.secretas = [...this.secretas(), secreta].sort((a, b) => a - b).join(',');
      this.sim.fx.push({ t: 'banner', texto: '🌀 Passagem secreta!', sub: `${p.s.nome} achou a fase secreta "${FASES_CASTELO[secreta - 1].nome}" — ela apareceu no mapa!` });
    }
    // o portal leva de volta para a última lanterna (para continuar a fase)
    const c = this.checkpoints.get(p.s.id) ?? this.nivel.inicio;
    p.s.x = c.x; p.s.y = c.y;
    this.invul.set(p.s.id, this.sim.agora + 1.5);
    this.enviar(p.s.id, { t: 'ir', x: c.x, y: c.y, fase: n });
  }

  /** Abre o mapa de fases (entre uma fase e outra): o telão escolhe para onde ir. */
  abrirMapa() {
    const st = this.st;
    st.mapaAberto = true;
    st.chefe = '';
    this.inimigos.clear(); st.monsters.clear();
    this.tiros.clear(); st.projs.clear();
    this.agendados = [];
    this.chefeAtivo = false;
    this.proximaEm = 0;
    for (const p of this.sim.players.values()) {
      p.s.vivo = true; p.s.vida = p.s.vidaMax; p.pergunta = null;
    }
    this.sim.fx.push({ t: 'banner', texto: '🗺️ Mapa das fases', sub: 'Gastem as moedas na loja e escolham a próxima fase no telão' });
  }

  /** Vai para a fase `n` (só as liberadas). */
  escolherFase(n: number) {
    n = Math.floor(Number(n));
    const liberada = FASES_CASTELO[n - 1]?.secreta ? this.secretas().has(n) : n >= 1 && n <= this.st.faseMax;
    if (!this.st.mapaAberto || !liberada) return false;
    this.carregarFase(n);
    return true;
  }

  /** No meio de uma fase: desiste dela e volta para o mapa (sem perder nada). */
  voltarAoMapa() {
    if (this.st.mapaAberto || this.derrotaEm) return false;
    this.abrirMapa();
    return true;
  }

  /** Telão (no mapa): liga/desliga habilidades do time e libera fases. */
  ajustar(habilidades?: string[], faseMax?: number) {
    if (Array.isArray(habilidades)) {
      this.habilidades = new Set(habilidades.map(String).filter(h => h in HABILIDADES) as Habilidade[]);
      this.st.habilidades = [...this.habilidades].join(',');
    }
    if (faseMax !== undefined && Number.isFinite(Number(faseMax))) {
      // não tranca fases já vencidas nem a que está sendo jogada
      const minimo = Math.max(1, ...this.concluidas(), this.st.mapaAberto ? 1 : this.nivel.numero);
      this.st.faseMax = Math.max(Math.min(minimo, NUM_FASES_CASTELO), Math.min(NUM_FASES_CASTELO, Math.round(Number(faseMax))));
    }
  }

  /** Telão: termina a aventura (pódio de vitória se o chefão final já caiu). */
  encerrarAventura() {
    if (this.concluidas().has(NUM_FASES_CASTELO)) this.vitoria();
    else this.sim.voltarLobby();
  }

  /** Loja do mapa: cada herói gasta as próprias moedas. */
  comprar(p: PlayerData, item: string) {
    if (!this.st.mapaAberto || !(item in LOJA_CASTELO)) return;
    const it = LOJA_CASTELO[item as ItemLoja];
    const minhas = this.compras.get(p.s.id) ?? {};
    const ja = minhas[item as ItemLoja] ?? 0;
    if (ja >= it.max) return this.sim.aviso(p.s.id, `Você já tem ${it.icone} ${it.nome}!`);
    if (item === 'ultimate' && p.s.superCarga >= ULTIMATE.cheia) return this.sim.aviso(p.s.id, 'Sua ultimate já está pronta! ⚡');
    if (p.s.moedas < it.preco) return this.sim.aviso(p.s.id, `Faltam ${it.preco - p.s.moedas} 🪙 para ${it.nome}`, 'ruim');
    p.s.moedas -= it.preco;
    minhas[item as ItemLoja] = ja + 1;
    this.compras.set(p.s.id, minhas);
    if (item === 'coracao') { p.s.vidaMax += 1; p.s.vida = p.s.vidaMax; }
    else if (item === 'vida') {
      this.st.vidasTime++;
      for (const q of this.sim.players.values()) if (q !== p) this.sim.aviso(q.s.id, `${p.s.nome} comprou uma vida para o time! 💖`, 'bom');
    } else if (item === 'ultimate') p.s.superCarga = ULTIMATE.cheia;
    else if (item === 'coroa') p.s.coroa = true;
    this.sim.aviso(p.s.id, `Comprou ${it.icone} ${it.nome}!`, 'bom');
  }

  criarInimigo(tipo: TipoInimigo, tx: number, ty: number) {
    const f = this.nivel.fase;
    const s = new MonsterState();
    s.id = this.sim.id('ci');
    s.tipo = tipo;
    s.raio = RAIO_INIMIGO[tipo];
    s.x = tx * TILE + TILE / 2;
    s.y = (ty + 1) * TILE;
    if (tipo === 'f') s.y -= TILE * 0.5;
    // cada fase tem os seus monstros (visual e nome)
    const mon = tipo === 'K' ? null : monstroDa(f, tipo, tx, ty);
    s.sprite = mon ? mon.sprite : f.chefe.sprite;
    s.tint = mon ? mon.tint ?? 0xffffff : f.chefe.tint;
    s.icone = mon?.nome ?? '';
    s.chefe = tipo === 'K';
    const jogadores = [...this.sim.players.values()].filter(p => p.s.conectado).length;
    const forca = 1 + 0.5 * (this.nivel.numero - 1);
    s.vidaMax = s.vida = tipo === 'K' ? vidaChefeCastelo(jogadores, f.chefe.vidaMult) : Math.round(VIDA_INIMIGO[tipo] * forca);
    this.st.monsters.set(s.id, s);
    this.inimigos.set(s.id, { s, tipo, dir: 1, baseX: s.x, baseY: s.y, prox: this.sim.agora + 1 + Math.random() * 2, congeladoAte: 0, vx: 0, vy: 0, chao: false });
    if (tipo === 'K') this.st.chefe = s.id;
  }

  // ------------------------------------------------------------------ loop
  tick(dt: number) {
    const agora = this.sim.agora;
    this.st.tempo = Math.floor(agora - this.inicio);
    this.st.relogio = Math.round(this.relogio * 100) / 100;
    this.st.temTelao = this.sim.telaoConectado();
    if (this.st.mapaAberto) return;
    for (const p of this.sim.players.values()) {
      if (!p.s.vivo && !this.derrotaEm && agora >= p.s.respawn) {
        const c = this.checkpoints.get(p.s.id) ?? this.nivel.inicio;
        p.s.vivo = true;
        p.s.vida = p.s.vidaMax;
        p.s.x = c.x; p.s.y = c.y;
        this.invul.set(p.s.id, agora + 2);
        this.enviar(p.s.id, { t: 'ir', x: c.x, y: c.y, fase: this.nivel.numero });
      }
      p.s.cd0 = Math.max(0, Math.round((p.t.cd0 - agora) * 10) / 10);
      p.s.cdMax0 = classeDe(p).especial.recarga;
      p.s.cd1 = Math.max(0, Math.round((p.t.cd1 - agora) * 10) / 10);
      p.s.cdMax1 = classeDe(p).magia.recarga;
    }
    const prontos = this.agendados.filter(a => agora >= a.em);
    if (prontos.length) { this.agendados = this.agendados.filter(a => agora < a.em); prontos.forEach(a => a.f()); }
    for (const ini of [...this.inimigos.values()]) {
      const congelado = agora < ini.congeladoAte;
      const ef = congelado ? 'congelado' : '';
      if (ini.s.efeitos !== ef) ini.s.efeitos = ef;
      if (!congelado) this.atualizarInimigo(ini, dt);
    }
    this.atualizarTiros(dt);
    if (this.derrotaEm && agora >= this.derrotaEm) { this.derrotaEm = 0; this.fimDeJogo(); return; }
    if (this.proximaEm && agora >= this.proximaEm) {
      this.proximaEm = 0;
      // até depois do chefão final o time volta para o mapa (para buscar os baús 💎 que faltam);
      // o telão encerra a aventura quando quiser (pódio)
      this.abrirMapa();
    }
  }

  /** Herói mais perto que o monstro consegue VER (paredes tapam a vista). */
  maisPerto(x: number, y: number, alcance: number): PlayerData | null {
    let melhor: PlayerData | null = null, d = alcance;
    for (const p of this.sim.players.values()) {
      if (!p.s.vivo || this.sim.protegido(p) || this.sim.agora < p.t.invis) continue;
      const dd = dist(x, y, p.s.x, p.s.y - 20);
      if (dd < d && this.visivel(x, y, p.s.x, p.s.y - 20)) { d = dd; melhor = p; }
    }
    return melhor;
  }

  private atualizarInimigo(ini: Inimigo, dt: number) {
    const s = ini.s, agora = this.sim.agora;
    const vel = 1 + 0.15 * (this.nivel.numero - 1);
    switch (ini.tipo) {
      case 'w': {
        const nx = s.x + ini.dir * 55 * vel * dt;
        const frente = Math.floor((nx + ini.dir * (s.raio + 2)) / TILE);
        const pe = Math.floor((s.y - 1) / TILE);
        const temChao = this.solido(frente, pe + 1) || this.vazada(frente, pe + 1);
        if (this.solido(frente, pe) || !temChao) ini.dir = ini.dir === 1 ? -1 : 1;
        else s.x = Math.round(nx * 10) / 10;
        break;
      }
      case 'f': {
        const alvo = this.maisPerto(s.x, s.y, 330);
        if (alvo) {
          const dx = alvo.s.x - s.x, dy = alvo.s.y - 10 - s.y, l = Math.hypot(dx, dy) || 1;
          s.x += (dx / l) * 75 * vel * dt; s.y += (dy / l) * 75 * vel * dt;
        } else {
          s.x += (ini.baseX + Math.sin(agora * 0.8 + ini.baseY) * 60 - s.x) * Math.min(1, dt * 2);
          s.y += (ini.baseY + Math.sin(agora * 1.7) * 20 - s.y) * Math.min(1, dt * 2);
        }
        s.x = Math.round(s.x * 10) / 10; s.y = Math.round(s.y * 10) / 10;
        break;
      }
      case 'j': {
        // saltador: fica parado e, quando vê um herói perto, pula na direção dele
        const alvo = this.maisPerto(s.x, s.y - 14, 300);
        if (ini.chao && alvo && agora >= ini.prox) {
          ini.prox = agora + 1.3 / vel;
          ini.vy = -620 - Math.random() * 120;
          ini.vx = Math.sign(alvo.s.x - s.x || 1) * (150 + Math.random() * 60) * vel;
          ini.dir = ini.vx < 0 ? -1 : 1;
        }
        ini.vy = Math.min(900, ini.vy + 2100 * dt);
        const corpo = { x: s.x, y: s.y, w: 22, h: 24, vx: ini.chao && ini.vy >= 0 ? 0 : ini.vx, vy: ini.vy };
        const ct = moverCorpo(corpo, dt, this.solido, this.vazada);
        ini.chao = ct.chao; ini.vy = corpo.vy;
        if (ct.parede) ini.vx = -ini.vx;
        s.x = Math.round(corpo.x * 10) / 10; s.y = Math.round(corpo.y * 10) / 10;
        if (s.y > this.st.mapaH) { this.inimigos.delete(s.id); this.st.monsters.delete(s.id); }
        break;
      }
      case 'e': {
        // espinhento: anda devagar e acelera quando vê um herói (pular em cima machuca!)
        const viu = this.maisPerto(s.x, s.y - 14, 260);
        if (viu) ini.dir = viu.s.x < s.x ? -1 : 1;
        const nx = s.x + ini.dir * (viu ? 95 : 40) * vel * dt;
        const frente = Math.floor((nx + ini.dir * (s.raio + 2)) / TILE);
        const pe = Math.floor((s.y - 1) / TILE);
        const temChao = this.solido(frente, pe + 1) || this.vazada(frente, pe + 1);
        if (this.solido(frente, pe) || !temChao) { if (!viu) ini.dir = ini.dir === 1 ? -1 : 1; }
        else s.x = Math.round(nx * 10) / 10;
        break;
      }
      case 't': {
        const alvo = this.maisPerto(s.x, s.y - 20, 440);
        if (alvo && agora >= ini.prox) {
          ini.prox = agora + 2.4 / vel;
          this.atirarInimigo(s.x, s.y - 26, alvo.s.x - s.x, alvo.s.y - 20 - (s.y - 26), 250 * vel, 0xff5577);
        }
        if (alvo) ini.dir = alvo.s.x < s.x ? -1 : 1;
        break;
      }
      case 'K': this.atualizarChefe(ini, dt); break;
    }
  }

  salaChefe() {
    const c = this.nivel.fase.salaChefe;
    return { x: c.cx * SALA_W * TILE, y: c.cy * SALA_H * TILE, w: SALA_W * TILE, h: SALA_H * TILE };
  }

  /** Jogadores dentro da sala do chefão. */
  naSalaDoChefe() {
    const sala = this.salaChefe();
    return [...this.sim.players.values()].filter(p => p.s.vivo && p.s.x > sala.x && p.s.x < sala.x + sala.w && p.s.y > sala.y && p.s.y < sala.y + sala.h);
  }

  private atualizarChefe(ini: Inimigo, dt: number) {
    const agora = this.sim.agora;
    const sala = this.salaChefe();
    if (!this.chefeAtivo) {
      const dentro = [...this.sim.players.values()].some(p => p.s.vivo
        && p.s.x > sala.x + TILE * 3 && p.s.x < sala.x + sala.w - TILE * 3 && p.s.y > sala.y && p.s.y < sala.y + sala.h - TILE);
      if (!dentro) return;
      this.chefeAtivo = true;
      ini.chefe = novoEstadoChefe(this.nivel.fase.chefe.padrao, agora);
      const ch = this.nivel.fase.chefe;
      this.sim.fx.push({ t: 'banner', texto: `👑 ${ch.nome}`, sub: `${ch.descricao}. Juntem-se para derrotá-lo!` });
    }
    atualizarChefeCastelo(this, ini, dt);
  }

  atirarInimigo(x: number, y: number, dx: number, dy: number, vel: number, cor: number, extra: Partial<Tiro> & { raio?: number; alcance?: number } = {}) {
    const l = Math.hypot(dx, dy) || 1;
    const { raio = 9, alcance = 620, ...resto } = extra;
    return this.criarTiro(x, y, (dx / l) * vel, (dy / l) * vel, alcance, false, '', cor, raio, '', 1, resto);
  }

  criarTiro(x: number, y: number, vx: number, vy: number, alcance: number, doJogador: boolean, dono: string, cor: number, raio: number, icone: string, dano: number, extra: Partial<Tiro> = {}) {
    const s = new ProjState();
    s.id = this.sim.id('ct');
    s.x = Math.round(x); s.y = Math.round(y); s.vx = Math.round(vx); s.vy = Math.round(vy);
    s.raio = raio; s.cor = cor; s.icone = icone; s.inimigo = !doJogador;
    this.st.projs.set(s.id, s);
    const t: Tiro = { s, vx, vy, restante: alcance, doJogador, dono, dano, atingidos: new Set(), ...extra };
    this.tiros.set(s.id, t);
    return t;
  }

  private atualizarTiros(dt: number) {
    const agora = this.sim.agora;
    for (const [id, t] of this.tiros) {
      if (t.orbita) {
        const o = t.orbita;
        if (agora < o.solta && this.st.monsters.has(o.centro.id)) {
          // gira em volta do dono (a velocidade mostrada é a tangente, para o desenho acompanhar)
          o.ang += o.vang * dt;
          const nx = o.centro.x + Math.cos(o.ang) * o.r, ny = o.centro.y - 50 + Math.sin(o.ang) * o.r;
          t.vx = (nx - t.s.x) / Math.max(dt, 1e-3); t.vy = (ny - t.s.y) / Math.max(dt, 1e-3);
          t.s.x = nx; t.s.y = ny;
          t.s.vx = Math.round(t.vx); t.s.vy = Math.round(t.vy);
          continue;
        }
        t.vx = Math.cos(o.ang) * o.vel; t.vy = Math.sin(o.ang) * o.vel;
        t.s.vx = Math.round(t.vx); t.s.vy = Math.round(t.vy);
        t.orbita = undefined;
      }
      if (t.segue && agora < t.segue.ate) {
        const alvo = this.sim.players.get(t.segue.pid);
        if (alvo?.s.vivo) {
          const quer = Math.atan2(alvo.s.y - 20 - t.s.y, alvo.s.x - t.s.x), tem = Math.atan2(t.vy, t.vx);
          let dif = quer - tem;
          while (dif > Math.PI) dif -= Math.PI * 2;
          while (dif < -Math.PI) dif += Math.PI * 2;
          const giro = Math.max(-t.segue.giro * dt, Math.min(t.segue.giro * dt, dif));
          const vel = Math.hypot(t.vx, t.vy), ang = tem + giro;
          t.vx = Math.cos(ang) * vel; t.vy = Math.sin(ang) * vel;
          t.s.vx = Math.round(t.vx); t.s.vy = Math.round(t.vy);
        }
      }
      if (t.gravidade) { t.vy = Math.min(900, t.vy + t.gravidade * dt); t.s.vy = Math.round(t.vy); }
      t.s.x += t.vx * dt; t.s.y += t.vy * dt;
      t.restante -= Math.hypot(t.vx, t.vy) * dt;
      const ttx = Math.floor(t.s.x / TILE), tty = Math.floor(t.s.y / TILE);
      const parede = this.solido(ttx, tty);
      // tiros dos heróis também quebram paredes rachadas
      if (parede && t.doJogador && tileAtual(this.nivel, this.removidos, ttx, tty) === 'x') {
        this.remover(chaveTile(ttx, tty));
        this.sim.fx.push({ t: 'quebra', x: ttx * TILE + 16, y: tty * TILE + 28, tipo: 'muralha' });
      }
      let fim = t.restante <= 0 || parede;
      if (!fim && t.doJogador) {
        for (const ini of [...this.inimigos.values()]) {
          if (t.atingidos.has(ini.s.id)) continue;
          if (dist(t.s.x, t.s.y, ini.s.x, ini.s.y - ini.s.raio) > ini.s.raio + t.s.raio + 6) continue;
          t.atingidos.add(ini.s.id);
          if (t.congela) ini.congeladoAte = Math.max(ini.congeladoAte, this.sim.agora + (ini.tipo === 'K' ? t.congela * 0.3 : t.congela));
          this.ferirInimigo(ini, t.dano, t.dono);
          if (!t.perfura) { fim = true; break; }
        }
      }
      if (fim && t.doJogador && t.explode) this.ferirArea(t.s.x, t.s.y, t.explode, t.dano, t.dono, 0, t.atingidos, 0xff7a1a);
      if (fim && !t.doJogador && t.gravidade && parede) this.sim.fx.push({ t: 'quebra', x: t.s.x, y: t.s.y, tipo: 'pedra' });
      if (fim) { this.tiros.delete(id); this.st.projs.delete(id); }
    }
  }

  /** Dano (e congelamento opcional) em todos os inimigos de um círculo. */
  private ferirArea(x: number, y: number, raio: number, dano: number, pid: string, congela = 0, ignorar?: Set<string>, cor = 0xffc21a) {
    this.sim.fx.push({ t: 'explosao', x, y, r: raio, cor });
    for (const ini of [...this.inimigos.values()]) {
      if (ignorar?.has(ini.s.id)) continue;
      if (dist(x, y, ini.s.x, ini.s.y - ini.s.raio) > raio + ini.s.raio) continue;
      if (congela) ini.congeladoAte = Math.max(ini.congeladoAte, this.sim.agora + (ini.tipo === 'K' ? congela * 0.3 : congela));
      if (dano) this.ferirInimigo(ini, dano, pid);
    }
  }

  private ferirInimigo(ini: Inimigo, dano: number, pid: string) {
    const s = ini.s;
    if (!this.inimigos.has(s.id)) return;
    if (ini.tipo === 'K' && !this.chefeAtivo) return;
    // chefão tonto (depois de bater na parede ou de um rasante) leva mais dano
    if (ini.tipo === 'K' && s.efeitos.includes('tonto')) dano = Math.ceil(dano * 1.5);
    const real = Math.min(dano, s.vida);
    s.vida = Math.max(0, s.vida - dano);
    this.sim.fx.push({ t: 'dano', x: s.x, y: s.y - s.raio * 2 - 6, v: dano, alvo: s.id, por: pid });
    const autor = this.sim.players.get(pid);
    // empurrão: o monstro recua para longe de quem bateu (o chefão quase não sai do lugar)
    if (autor && s.vida > 0) this.empurrarInimigo(ini, autor.s.x < s.x ? 1 : -1, ini.tipo === 'K' ? 6 : 16);
    if (autor) this.carregar(autor, real * ULTIMATE.porDano + (s.vida <= 0 ? ULTIMATE.porAbate : 0));
    if (s.vida > 0) return;
    this.inimigos.delete(s.id);
    this.st.monsters.delete(s.id);
    this.sim.fx.push({ t: 'queda', x: s.x, y: s.y - s.raio });
    const p = this.sim.players.get(pid);
    if (p) p.s.monstros++;
    if (ini.tipo === 'K') {
      this.st.chefe = '';
      const primeira = !this.concluidas().has(this.nivel.numero);
      // derrotar de novo um chefão já vencido dá menos moedas (para não valer a pena só repetir)
      for (const q of this.sim.players.values()) { q.s.moedas += primeira ? 25 : 8; q.s.vida = q.s.vidaMax; }
      this.sim.fx.push({ t: 'explosao', x: s.x, y: s.y - 40, r: 160, cor: 0xffc21a });
      const ultima = this.nivel.numero === NUM_FASES_CASTELO;
      if (primeira) this.st.concluidas = [...this.concluidas(), this.nivel.numero].sort((a, b) => a - b).join(',');
      if (!this.nivel.fase.secreta) this.st.faseMax = Math.min(NUM_FASES_CASTELO, Math.max(this.st.faseMax, this.nivel.numero + 1));
      this.sim.fx.push({ t: 'banner', texto: ultima ? '🏆 Aventura completa!' : `⭐ Fase ${this.nivel.numero} concluída!`, sub: ultima ? `Vocês derrotaram ${this.nivel.fase.chefe.nome}! Voltem às fases e achem todos os baús 💎` : 'Voltando para o mapa das fases…' });
      for (const t of this.tiros.values()) if (!t.doJogador) this.st.projs.delete(t.s.id);
      for (const [id, t] of this.tiros) if (!t.doJogador) this.tiros.delete(id);
      this.proximaEm = this.sim.agora + 4;
    } else if (p) {
      p.s.moedas += 2;
      this.sim.fx.push({ t: 'moedas', x: s.x, y: s.y - 30, v: 2 });
    }
  }

  /** Empurra o monstro `px` pixels na direção `d`, sem atravessar paredes nem cair de plataforma. */
  private empurrarInimigo(ini: Inimigo, d: 1 | -1, px: number) {
    const s = ini.s;
    for (let passo = 0; passo < px; passo += 4) {
      const nx = s.x + d * 4;
      const borda = Math.floor((nx + d * s.raio) / TILE), pe = Math.floor((s.y - 1) / TILE);
      if (this.solido(borda, pe) || this.solido(borda, Math.floor((s.y - s.raio) / TILE))) break;
      // quem anda no chão não é empurrado para fora da beirada
      if (ini.tipo !== 'f' && ini.tipo !== 'K' && !this.solido(borda, pe + 1) && !this.vazada(borda, pe + 1)) break;
      s.x = Math.round(nx * 10) / 10;
    }
  }

  /** Ponto livre mais alto acima de (x, y), até `max` pixels (para coisas que caem do céu não nascerem dentro do teto). */
  private alturaLivre(x: number, y: number, max: number) {
    let topo = y;
    const tx = Math.floor(x / TILE);
    for (let dy = 16; dy <= max; dy += 16) {
      if (this.solido(tx, Math.floor((y - dy) / TILE))) break;
      topo = y - dy;
    }
    return topo;
  }

  /** Espaço livre (px) andando de (x, y) na direção d até achar parede, no máximo `max`. */
  private livreAFrente(x: number, y: number, d: number, max: number) {
    const ty = Math.floor(y / TILE);
    for (let dx = 16; dx <= max; dx += 16) if (this.solido(Math.floor((x + d * dx) / TILE), ty)) return dx - 16;
    return max;
  }

  /** Lado com espaço para uma chuva (meteoros, flechas): o da frente, ou o de trás se estiver de cara para a parede. */
  private ladoDaChuva(x: number, y: number, d: number, max: number) {
    const frente = this.livreAFrente(x, y, d, max);
    if (frente >= 120) return { d, livre: frente };
    const tras = this.livreAFrente(x, y, -d, max);
    return tras > frente ? { d: -d, livre: tras } : { d, livre: frente };
  }

  /** Enche a barra da ultimate (0..3). */
  private carregar(p: PlayerData, v: number) {
    if (!(v > 0) || p.s.superCarga >= ULTIMATE.cheia) return;
    p.s.superCarga = Math.min(ULTIMATE.cheia, Math.round((p.s.superCarga + v) * 100) / 100);
    if (p.s.superCarga >= ULTIMATE.cheia) this.sim.aviso(p.s.id, `${classeDe(p).ultimate.icone} ULTIMATE PRONTA! ${classeDe(p).ultimate.nome}`, 'bom');
  }

  /** Cria os tiros de um ataque (básico ou magia) na direção dada. */
  private disparar(p: PlayerData, def: TiroCastelo, dx: number, dy: number) {
    const base = Math.atan2(dy, dx), qtd = def.qtd ?? 1, leque = def.leque ?? 0;
    for (let i = 0; i < qtd; i++) {
      const ang = qtd === 1 ? base : base - leque / 2 + (leque * i) / (qtd - 1);
      this.criarTiro(p.s.x + Math.cos(ang) * 12, p.s.y - 22, Math.cos(ang) * def.vel, Math.sin(ang) * def.vel, def.alcance, true, p.s.id, def.cor, def.raio, def.icone, def.dano,
        { perfura: def.perfura, explode: def.explode, congela: def.congela });
    }
  }

  /** Ultimate de cada classe (precisa da barra cheia). */
  private ultimate(p: PlayerData, dir: number) {
    const a = this.sim.agora;
    if (!p.s.vivo || p.pergunta || p.s.superCarga < ULTIMATE.cheia) return;
    p.s.superCarga = 0;
    const cl = classeDe(p);
    const x = p.s.x, y = p.s.y - 22, d = dir < 0 ? -1 : 1;
    this.sim.fx.push({ t: 'banner', texto: `${cl.ultimate.icone} ${cl.ultimate.nome}!`, sub: p.s.nome });
    switch (cl.ultimate.id) {
      case 'terremoto':
        this.ferirArea(x, y, 420, 4, p.s.id, 2, undefined, 0x8d6e63);
        break;
      case 'meteoros': {
        const lado = this.ladoDaChuva(x, y, d, 540);
        for (let i = 0; i < 12; i++) {
          this.agendados.push({ em: a + i * 0.15, f: () => {
            const dd = lado.d;
            const mx = x + dd * (30 + Math.random() * Math.max(30, lado.livre - 30));
            const topo = this.alturaLivre(mx, y, 420);
            const queda = y - topo;
            // cai na diagonal, partindo de um lugar livre (em salas baixas cai de mais perto)
            this.criarTiro(mx - dd * queda * 0.38, topo + 8, dd * 300, 780, queda + 300, true, p.s.id, 0xff7043, 14, '🔥', 3, { explode: 70 });
          } });
        }
        break;
      }
      case 'flechaGigante':
        for (let i = 0; i < 3; i++) {
          this.agendados.push({ em: a + i * 0.25, f: () => this.criarTiro(x, y, d * 1100, 0, 1200, true, p.s.id, 0xffd54f, 20, '➶', 5, { perfura: true }) });
        }
        break;
      case 'floresta':
        for (const q of this.sim.players.values()) {
          if (!q.s.vivo) continue;
          const antes = q.s.vida;
          q.s.vida = q.s.vidaMax;
          if (q.s.vida > antes) this.sim.fx.push({ t: 'dano', x: q.s.x, y: q.s.y - 50, v: q.s.vida - antes, cura: true });
          this.sim.fx.push({ t: 'cura', x: q.s.x, y: q.s.y - 20, r: 90 });
        }
        this.ferirArea(x, y, 320, 3, p.s.id, 3, undefined, 0x66bb6a);
        break;
      case 'laminas':
        for (let onda = 0; onda < 4; onda++) {
          this.agendados.push({ em: a + onda * 0.3, f: () => {
            for (let i = 0; i < 10; i++) {
              const ang = (i / 10) * Math.PI * 2 + onda * 0.3;
              this.criarTiro(p.s.x, p.s.y - 22, Math.cos(ang) * 700, Math.sin(ang) * 700, 520, true, p.s.id, 0xb0bec5, 10, '✴️', 2, { perfura: true });
            }
          } });
        }
        break;
      case 'eraGelo':
        this.ferirArea(x, y, 700, 3, p.s.id, 5, undefined, 0x81d4fa);
        break;
    }
  }

  private resumo() {
    return [...this.sim.players.values()].map(p => p.s)
      .sort((a, b) => b.moedas - a.moedas || b.acertos - a.acertos)
      .map(s => ({ id: s.id, nome: s.nome, classe: s.classe, moedas: s.moedas, acertos: s.acertos, monstros: s.monstros }));
  }

  private fimDeJogo() {
    this.sim.iniciarPodioCastelo({ modo: 'castelo', resultado: 'derrota', fase: this.nivel.numero, faseNome: this.nivel.fase.nome, tempo: Math.floor(this.sim.agora - this.inicio), fases: NUM_FASES_CASTELO, jogadores: this.resumo() });
  }

  private vitoria() {
    const jogadores = [...this.sim.players.values()].map(p => p.s)
      .sort((a, b) => b.moedas - a.moedas || b.acertos - a.acertos)
      .map(s => ({ id: s.id, nome: s.nome, classe: s.classe, moedas: s.moedas, acertos: s.acertos, monstros: s.monstros }));
    this.sim.iniciarPodioCastelo({ modo: 'castelo', resultado: 'vitoria', tempo: Math.floor(this.sim.agora - this.inicio), fases: NUM_FASES_CASTELO, jogadores });
  }

  private morrer(p: PlayerData) {
    if (!p.s.vivo) return;
    p.s.vivo = false;
    p.s.vida = 0;
    p.s.respawn = this.sim.agora + 2;
    p.s.moedas = Math.floor(p.s.moedas * 0.8);
    this.sim.fx.push({ t: 'queda', x: p.s.x, y: p.s.y - 20 });
    const st = this.st;
    if (st.vidasTime <= 0) {
      // sem vidas sobrando: fim da aventura
      if (!this.derrotaEm) {
        this.derrotaEm = this.sim.agora + 4;
        this.sim.fx.push({ t: 'banner', texto: '💀 Fim de jogo', sub: `O time chegou até a fase ${this.nivel.numero}: ${this.nivel.fase.nome}` });
      }
      return;
    }
    st.vidasTime--;
    const resto = st.vidasTime === 0 ? 'ÚLTIMA VIDA do time! Cuidado!' : `Restam ${st.vidasTime} ${st.vidasTime === 1 ? 'vida' : 'vidas'} do time`;
    for (const q of this.sim.players.values()) this.sim.aviso(q.s.id, q === p ? `Você caiu! ${resto} 🏮` : `${p.s.nome} caiu. ${resto}`, st.vidasTime <= 1 ? 'ruim' : 'info');
  }

  /** Protegido por um Escudo (o próprio ou de um guerreiro por perto) ou pelo Passo das Sombras. */
  private blindado(p: PlayerData) {
    const a = this.sim.agora;
    if (a < p.t.escudo || a < p.t.invis) return true;
    for (const q of this.sim.players.values()) {
      if (q !== p && q.s.vivo && a < q.t.escudo && dist(p.s.x, p.s.y, q.s.x, q.s.y) < 130) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ especiais de cada classe
  private especial(p: PlayerData, dir: number) {
    const a = this.sim.agora;
    if (!p.s.vivo || p.pergunta || a < p.t.cd0) return;
    const cl = classeDe(p);
    p.t.cd0 = a + cl.especial.recarga;
    const x = p.s.x, y = p.s.y - 22, d = dir < 0 ? -1 : 1;
    this.sim.fx.push({ t: 'levelup', x, y: y - 40, texto: `${cl.especial.icone} ${cl.especial.nome}` });
    switch (cl.especial.id) {
      case 'escudo':
        p.t.escudo = a + 3;
        this.sim.fx.push({ t: 'cura', x, y, r: 130 });
        break;
      case 'explosao':
        this.ferirArea(x, y, 210, 3, p.s.id, 0, undefined, 0xb388ff);
        break;
      case 'chuvaFlechas': {
        const lado = this.ladoDaChuva(x, y, d, 360);
        for (let i = 0; i < 10; i++) {
          this.agendados.push({ em: a + i * 0.09, f: () => {
            const ax = x + lado.d * (30 + Math.random() * Math.max(30, lado.livre - 30));
            const topo = this.alturaLivre(ax, y, 320);
            this.criarTiro(ax, topo + 8, 0, 820, y - topo + 300, true, p.s.id, 0xffd54f, 9, '➶', 1);
          } });
        }
        break;
      }
      case 'cura':
        for (const q of this.sim.players.values()) {
          if (!q.s.vivo || dist(x, y, q.s.x, q.s.y) > 300) continue;
          const antes = q.s.vida;
          q.s.vida = Math.min(q.s.vidaMax, q.s.vida + 2);
          if (q.s.vida > antes) this.sim.fx.push({ t: 'dano', x: q.s.x, y: q.s.y - 50, v: q.s.vida - antes, cura: true });
        }
        this.sim.fx.push({ t: 'cura', x, y, r: 300 });
        break;
      case 'sombra':
        p.t.invis = a + 2.5;
        break;
      case 'nevasca':
        this.ferirArea(x, y, 260, 1, p.s.id, 3, undefined, 0x81d4fa);
        break;
    }
  }

  // ------------------------------------------------------------------ mensagens dos jogadores
  private remover(chave: string) {
    this.removidos.add(chave);
    this.st.removidos.push(chave);
  }

  /** Distância do herói até o centro de um bloco. */
  private perto(p: PlayerData, tx: number, ty: number, max: number) {
    return dist(p.s.x, p.s.y - 20, tx * TILE + TILE / 2, ty * TILE + TILE / 2) <= max;
  }

  mensagem(pid: string, m: PlatMsg) {
    const p = this.sim.players.get(pid);
    if (!p || this.sim.etapa !== 'castelo' || !m || typeof m !== 'object') return;
    const agora = this.sim.agora;
    const tx = Math.floor(Number((m as { tx?: number }).tx)), ty = Math.floor(Number((m as { ty?: number }).ty));
    const tile = Number.isFinite(tx) && Number.isFinite(ty) ? tileAtual(this.nivel, this.removidos, tx, ty) : '';
    switch (m.t) {
      case 'pos': {
        if (!p.s.vivo || p.pergunta || agora < this.ignorarPosAte) return;
        const x = Number(m.x), y = Number(m.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        p.s.x = Math.round(Math.max(0, Math.min(this.st.mapaW, x)));
        p.s.y = Math.round(Math.max(0, Math.min(this.st.mapaH, y)));
        p.s.anim = String(m.a ?? 'parado').slice(0, 10);
        if (m.d) p.s.dirX = m.d < 0 ? -1 : 1;
        return;
      }
      case 'golpe': {
        const ini = this.inimigos.get(String(m.id));
        if (!ini || !p.s.vivo) return;
        if (dist(p.s.x, p.s.y - 20, ini.s.x, ini.s.y - ini.s.raio) > 120 + ini.s.raio) return;
        const chave = `${pid}:${ini.s.id}`;
        if (agora < (this.ultGolpe.get(chave) ?? 0)) return;
        this.ultGolpe.set(chave, agora + 0.15);
        const b = classeDe(p).basico;
        this.ferirInimigo(ini, b.tipo === 'perto' ? b.dano : 1, pid);
        return;
      }
      case 'tiro': {
        if (!p.s.vivo || p.pergunta) return;
        const dx = Number(m.dx) || 0, dy = Number(m.dy) || 0, l = Math.hypot(dx, dy);
        if (l < 0.01) return;
        const cl = classeDe(p);
        if (m.tipo === 'basico') {
          // ataque normal à distância (mago, arqueiro, druida, elementalista)
          if (cl.basico.tipo !== 'tiro' || agora < (this.ultBasico.get(pid) ?? 0)) return;
          this.ultBasico.set(pid, agora + cl.basico.recarga);
          this.disparar(p, cl.basico, dx, dy);
          return;
        }
        if (agora < p.t.cd1) return;
        p.t.cd1 = agora + cl.magia.recarga;
        this.disparar(p, cl.magia, dx, dy);
        return;
      }
      case 'ultimate':
        this.ultimate(p, Number(m.d) || 1);
        return;
      case 'lava':
        if (p.s.vivo && !this.sim.protegido(p)) { this.sim.fx.push({ t: 'explosao', x: p.s.x, y: p.s.y - 10, r: 50, cor: 0xff6d00 }); this.morrer(p); }
        return;
      case 'especial':
        this.especial(p, Number(m.d) || 1);
        return;
      case 'ferido': {
        if (!p.s.vivo || this.sim.protegido(p) || agora < (this.invul.get(pid) ?? 0) || this.blindado(p)) return;
        p.s.vida -= 1;
        this.invul.set(pid, agora + 1.2);
        this.sim.fx.push({ t: 'dano', x: p.s.x, y: p.s.y - 50, v: 1 });
        if (p.s.vida <= 0) this.morrer(p);
        return;
      }
      case 'portal':
        if (tile === 'O' && p.s.vivo && this.perto(p, tx, ty, 80)) this.portal(p);
        return;
      case 'pegar': {
        if ((tile !== 'o' && tile !== 'H' && tile !== 'V') || !this.perto(p, tx, ty, 64)) return;
        this.remover(chaveTile(tx, ty));
        if (tile === 'V') {
          this.st.vidasTime++;
          this.sim.fx.push({ t: 'levelup', x: tx * TILE + 16, y: ty * TILE, texto: '💖 +1 vida do time!' });
          for (const q of this.sim.players.values()) this.sim.aviso(q.s.id, `${p.s.nome} achou uma vida extra! 💖 Agora o time tem ${this.st.vidasTime}`, 'bom');
        } else if (tile === 'o') {
          p.s.moedas += 1;
          this.sim.fx.push({ t: 'moedas', x: tx * TILE + 16, y: ty * TILE, v: 1 });
        } else {
          for (const q of this.sim.players.values()) { q.s.vidaMax += 1; if (q.s.vivo) q.s.vida = q.s.vidaMax; }
          this.sim.fx.push({ t: 'levelup', x: tx * TILE + 16, y: ty * TILE, texto: '❤️ +1 coração para o time!' });
          for (const q of this.sim.players.values()) this.sim.aviso(q.s.id, `${p.s.nome} achou um coração extra! ❤️ +1 para todos`, 'bom');
        }
        return;
      }
      case 'bau': {
        if (tile !== 'E' || p.pergunta || !this.perto(p, tx, ty, 90)) return;
        if (this.segredos().has(chaveSegredo(this.nivel.numero, tx, ty))) return;
        if (agora < (this.ultBau.get(pid) ?? 0)) return;
        this.ultBau.set(pid, agora + 3);
        this.pendente.set(pid, { tipo: 'tesouro', tx, ty });
        this.sim.abrirPergunta(p, 'tesouro');
        return;
      }
      case 'botao': {
        if (tile !== 'u' || !p.s.vivo || !this.perto(p, tx, ty, 70)) return;
        const sala = salaDoTile(tx, ty), ate = Math.round((this.relogio + PORTAO_ABERTO_S) * 10) / 10;
        if ((this.st.portoes.get(sala) ?? -1) < ate - 0.3) this.st.portoes.set(sala, ate);
        return;
      }
      case 'comprar':
        this.comprar(p, String(m.item));
        return;
      case 'fase':
        if (!this.sim.telaoConectado()) this.escolherFase(Number(m.n));
        return;
      case 'mapa':
        if (!this.sim.telaoConectado()) this.voltarAoMapa();
        return;
      case 'altar': {
        const hab = HAB_DO_TILE[tile];
        if (!hab || this.habilidades.has(hab) || p.pergunta || !this.perto(p, tx, ty, 90)) return;
        if (agora < (this.ultAltar.get(pid) ?? 0)) return;
        this.ultAltar.set(pid, agora + 3);
        this.pendente.set(pid, { tipo: 'altar', hab });
        this.sim.abrirPergunta(p, 'altar');
        return;
      }
      case 'check': {
        if (tile !== 'c' || !this.perto(p, tx, ty, 70)) return;
        const novo = { x: tx * TILE + TILE / 2, y: (ty + 1) * TILE };
        const atual = this.checkpoints.get(pid);
        if (atual && atual.x === novo.x && atual.y === novo.y) return;
        this.checkpoints.set(pid, novo);
        p.s.vida = p.s.vidaMax;
        this.sim.fx.push({ t: 'cura', x: novo.x, y: novo.y - 20, r: 70 });
        this.enviar(pid, { t: 'check', tx, ty });
        this.sim.aviso(pid, 'Lanterna acesa! 🏮 Vida cheia e você volta aqui se cair', 'bom');
        return;
      }
      case 'quebrar': {
        // parede rachada: qualquer golpe; cristal: só com Dash; chão rachado: só com Pisão (quebra o pedaço inteiro)
        const precisa = tile === 'k' ? 'dash' : tile === 'r' ? 'pisao' : '';
        if ((tile !== 'x' && !precisa) || (precisa && !this.habilidades.has(precisa as Habilidade)) || !this.perto(p, tx, ty, 130)) return;
        for (const [qx, qy] of tile === 'r' ? this.pedacoRachado(tx, ty) : [[tx, ty]]) {
          this.remover(chaveTile(qx, qy));
          this.sim.fx.push({ t: 'quebra', x: qx * TILE + 16, y: qy * TILE + 16, tipo: tile === 'k' ? 'cristal' : 'muralha' });
        }
        return;
      }
    }
  }

  /** Blocos de chão rachado ligados ao (tx, ty) — quebram todos juntos. */
  private pedacoRachado(tx: number, ty: number): [number, number][] {
    const vistos = new Set<string>(), fila: [number, number][] = [[tx, ty]], lista: [number, number][] = [];
    while (fila.length && lista.length < 16) {
      const [x, y] = fila.shift()!;
      const k = chaveTile(x, y);
      if (vistos.has(k) || tileAtual(this.nivel, this.removidos, x, y) !== 'r') continue;
      vistos.add(k); lista.push([x, y]);
      fila.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return lista;
  }

  /** Recompensa das perguntas do castelo. */
  resposta(p: PlayerData, origem: OrigemPergunta, acertou: boolean): string {
    const pend = this.pendente.get(p.s.id);
    this.pendente.delete(p.s.id);
    if (origem === 'tesouro') {
      if (!pend || pend.tx === undefined || pend.ty === undefined) return '';
      if (!acertou) return 'O baú continua trancado. Toque nele de novo para outra pergunta!';
      const chave = chaveSegredo(this.nivel.numero, pend.tx, pend.ty);
      if (this.segredos().has(chave)) return '';
      this.st.segredos = [...this.segredos(), chave].join(';');
      for (const q of this.sim.players.values()) q.s.moedas += MOEDAS_TESOURO;
      this.carregar(p, ULTIMATE.porAcerto);
      const total = this.segredos().size;
      this.sim.fx.push({ t: 'banner', texto: '💎 Tesouro secreto!', sub: `${p.s.nome} abriu um baú: +${MOEDAS_TESOURO} 🪙 para cada herói (${total} 💎 achados)` });
      this.sim.fx.push({ t: 'moedas', x: pend.tx * TILE + 16, y: pend.ty * TILE, v: MOEDAS_TESOURO });
      return `💎 Tesouro aberto! +${MOEDAS_TESOURO} 🪙 para todo o time`;
    }
    const hab = pend?.hab;
    if (!hab) return '';
    if (!acertou) return 'Toque no altar de novo para tentar outra pergunta!';
    if (!this.habilidades.has(hab)) {
      this.habilidades.add(hab);
      this.st.habilidades = [...this.habilidades].join(',');
      const h = HABILIDADES[hab];
      this.sim.fx.push({ t: 'banner', texto: `${h.icone} ${h.nome}!`, sub: h.dica });
      for (const q of this.sim.players.values()) this.sim.aviso(q.s.id, `${p.s.nome} liberou ${h.icone} ${h.nome} para o time!`, 'bom');
    }
    return `${HABILIDADES[hab].icone} ${HABILIDADES[hab].nome} liberado para o time!`;
  }
}
