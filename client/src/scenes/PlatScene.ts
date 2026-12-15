import Phaser from 'phaser';
import type { Room } from 'colyseus.js';
import {
  CLASSES, CLASSE_CASTELO, FisicaHeroi, HAB_DO_TILE, HABILIDADES, MOVEL, PORTAO_ABERTO_S, SALA_H, SALA_W, SOLIDOS, TILE,
  chaveSegredo, chaveTile, montarCastelo, piscaAtivo, posMovel, posSerra, salaDoTile, tileAtual, tileEm,
  type ClassId, type FxMsg, type PlataformaMovel, type PlatMsg, type PlatServMsg,
} from '@rpg/shared';
import { ATLAS, alturaQuadro, animDe } from './sprites';
import { gerarTexturas } from './texturas';
import { T, gerarTexturasCastelo, type TemaCastelo } from './texturasCastelo';
import { visualProjetil } from './efeitosPoder';
import { corrigirCamera } from '../ui/telaEstavel';
import { banner } from '../ui/dom';

const TXT_FONT = '"Trebuchet MS","Segoe UI",sans-serif';
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const ALTURA_HEROI = 56;

/** Controles do modo Castelo (preenchidos pelo HUD). */
export interface ControlesCastelo {
  x: number; y: number; segurandoPulo: boolean;
  /** segurando o ataque (heróis de longe atiram sem parar) */
  segurandoAtaque?: boolean;
  /** ponto do mouse no mundo, para mirar enquanto segura (null = sem mouse) */
  mouse?: { x: number; y: number } | null;
}
type Acao = 'pular' | 'atacar' | 'atirar' | 'dash' | 'especial' | 'ultimate';

interface HeroiVis { c: Phaser.GameObjects.Container; corpo: Phaser.GameObjects.Sprite; nome: Phaser.GameObjects.Text; bolha: Phaser.GameObjects.Arc; coroa: Phaser.GameObjects.Text; x: number; y: number; classe: string; visto: boolean }
interface MovelVis { tipo: string; tx: number; ty: number; img: Phaser.GameObjects.Image; x: number; y: number }
interface InimigoVis {
  c: Phaser.GameObjects.Container; corpo: Phaser.GameObjects.Sprite; vida: Phaser.GameObjects.Graphics; x: number; y: number; raio: number; visto: boolean; ultVida: number;
  /** barra de vida: pedaço laranja que mostra quanto caiu (desce devagar depois de um instante) */
  rastro: number; rastroEspera: number;
  /** flash branco do impacto até (ms) */
  flashAte: number; tipo: string;
}

export class PlatScene extends Phaser.Scene {
  room!: Room;
  meuId = '';
  modo: 'jogador' | 'telao' = 'jogador';
  ctrl: ControlesCastelo = { x: 0, y: 0, segurandoPulo: false };
  private nivel = montarCastelo();
  private removidos = new Set<string>();
  private nRemovidos = 0;
  private mapa?: Phaser.Tilemaps.Tilemap;
  private camada?: Phaser.Tilemaps.TilemapLayer;
  private montado = false;
  private objetos: Phaser.GameObjects.GameObject[] = [];
  private pegaveis = new Map<string, Phaser.GameObjects.GameObject>();
  private altares = new Map<string, Phaser.GameObjects.Container>();
  private lanternas = new Map<string, Phaser.GameObjects.Container>();
  private herois = new Map<string, HeroiVis>();
  private inimigos = new Map<string, InimigoVis>();
  private tiros = new Map<string, { c: Phaser.GameObjects.Container; giro: any; x: number; y: number; vx: number; vy: number; visto: boolean }>();
  private faseMontada = 0;
  /** tábuas que desmoronam: tremendo (cai em) e caídas (volta em) — só neste aparelho */
  private tremendo = new Map<string, number>();
  private caidas = new Map<string, number>();
  private serras: { img: Phaser.GameObjects.Image; c: { tipo: string; tx: number; ty: number }; x: number; y: number }[] = [];
  /** plataformas móveis, blocos que piscam, portões, botões e baús secretos desta fase */
  private moveis: MovelVis[] = [];
  private piscas: { tx: number; ty: number; ch: string }[] = [];
  private portoes: { tx: number; ty: number }[] = [];
  private botoes = new Map<string, Phaser.GameObjects.Image>();
  private baus = new Map<string, Phaser.GameObjects.Sprite>();
  /** portões abertos por mim (antes da confirmação do servidor) */
  private portaoLocal = new Map<string, number>();
  private ultPisca = -1;
  /** relógio da fase (acompanha o do servidor) */
  private relogio = 0;
  /** "vá para" que chegou antes do mapa da fase nova */
  private irPendente: { x: number; y: number } | null = null;
  // meu herói
  private fis = new FisicaHeroi(0, 0);
  private get eu() { return this.fis.c; }
  private euPronto = false;
  private apertou: Record<Acao, number> = { pular: -9, atacar: -9, atirar: -9, dash: -9, especial: -9, ultimate: -9 };
  private invulAte = 0;
  private golpeAte = 0;
  private seguro = { x: 0, y: 0 };
  private proxSeguro = 0;
  private proxEnvio = 0;
  private enviados = new Map<string, number>();
  private minhaLanterna = '';
  private agora = 0;

  /** congelada do impacto (ms do relógio do Phaser): o mundo para um instante quando o MEU golpe acerta */
  private paradaAte = 0;

  constructor() { super({ key: 'castelo', active: true }); }

  iniciar(room: Room, meuId: string, modo: 'jogador' | 'telao') {
    this.room = room;
    this.meuId = meuId;
    this.modo = modo;
    room.onMessage('fx', (lista: FxMsg[]) => { if (room.state.etapa === 'castelo') lista.forEach(f => this.efeito(f)); });
    room.onMessage('plat', (m: PlatServMsg) => {
      if (m.t === 'ir' && m.fase !== this.faseMontada) { this.irPendente = { x: m.x, y: m.y }; return; }
      if (m.t === 'ir') { this.fis.ir(m.x, m.y); this.seguro = { x: m.x, y: m.y }; this.invulAte = this.agora + 2; }
      if (m.t === 'check') { this.minhaLanterna = chaveTile(m.tx, m.ty); this.acenderLanternas(); }
      if (m.t === 'vento') { this.fis.ventar(m.vx, m.dur); this.efeitoVento(m.vx, m.dur); }
    });
  }

  create() {
    gerarTexturas(this);
    for (const t of ['castelo', 'mina', 'torre', 'gelo'] as TemaCastelo[]) gerarTexturasCastelo(this, t);
    this.cameras.main.setVisible(false);
    this.scale.on('resize', () => { corrigirCamera(this); this.ajustarZoom(); });
  }

  /** O HUD chama ao apertar um botão (guarda o momento para o "buffer" de pulo etc.). */
  /** `mira` (opcional, em pixels do mundo) = o ataque/magia vai na direção desse ponto (mouse). */
  apertar(a: Acao, mira?: { x: number; y: number }) {
    this.apertou[a] = this.agora;
    if (a === 'atacar') this.miraGolpe = mira ?? null;
    if (a === 'atirar') this.miraTiro = mira ?? null;
  }
  private miraGolpe: { x: number; y: number } | null = null;
  private miraTiro: { x: number; y: number } | null = null;

  /** Direção sendo arrastada num botão do celular (para desenhar a seta de mira). */
  miraToque: { x: number; y: number } | null = null;
  private setaMira?: Phaser.GameObjects.Graphics;
  /** Vira o herói para um lado (usado pelos botões do celular). */
  virar(d: 1 | -1) { this.fis.olhando = d; }

  /** Converte coordenadas da tela (clientX/Y) para o mundo. */
  telaParaMundo(cx: number, cy: number) {
    const r = this.game.canvas.getBoundingClientRect();
    const p = this.cameras.main.getWorldPoint(cx - r.left, cy - r.top);
    return { x: p.x, y: p.y };
  }
  minhaPosicao() { return { x: this.eu.x, y: this.eu.y }; }

  private ajustarZoom() {
    const w = this.scale.width, h = this.scale.height;
    if (this.modo === 'jogador') this.cameras.main.setZoom(Phaser.Math.Clamp(Math.min(w / 1000, h / 560) * 1.25, 0.8, 1.7));
  }

  private solido = (tx: number, ty: number) => {
    if (this.caidas.has(chaveTile(tx, ty))) return false;
    const t = tileAtual(this.nivel, this.removidos, tx, ty);
    if (t === 'G') return !this.portaoAberto(tx, ty);
    // o Dash atravessa (e quebra) cristal; o Pisão atravessa (e quebra) chão rachado
    if (t === 'k' && this.fis.dashando && this.habilidades().has('dash')) return false;
    if (t === 'r' && this.fis.pisando && this.habilidades().has('pisao')) return false;
    return SOLIDOS.has(t);
  };
  private vazada = (tx: number, ty: number) => {
    const t = tileAtual(this.nivel, this.removidos, tx, ty);
    return t === '-' || ((t === 'Y' || t === 'N') && piscaAtivo(t, this.relogio));
  };
  private tipoTile = (tx: number, ty: number) => tileAtual(this.nivel, this.removidos, tx, ty);
  private portaoAberto(tx: number, ty: number) {
    const sala = salaDoTile(tx, ty);
    const ate = Math.max(this.room.state.portoes?.get(sala) ?? -1, this.portaoLocal.get(sala) ?? -1);
    return this.relogio < ate;
  }
  private habilidades(): Set<string> { return new Set(String(this.room.state.habilidades || '').split(',').filter(Boolean)); }
  private enviar(m: PlatMsg) { this.room.send('plat', m); }
  /** Envia no máximo uma vez a cada `ms` para a mesma chave. */
  private enviarUmaVez(chave: string, m: PlatMsg, ms = 800) {
    if (this.time.now < (this.enviados.get(chave) ?? 0)) return;
    this.enviados.set(chave, this.time.now + ms);
    this.enviar(m);
  }

  // ------------------------------------------------------------------ montagem do mapa
  private montar() {
    this.montado = true;
    this.nivel = montarCastelo(this.room.state.fase || 1);
    this.faseMontada = this.nivel.numero;
    const n = this.nivel;
    const tema = n.fase.tema;
    const W = n.w * TILE, H = n.h * TILE;
    // fundo em camadas (parallax), diferente em cada fase
    const ceu = tema === 'mina' ? 'mina_ceu' : tema === 'torre' ? 'torre_ceu' : tema === 'gelo' ? 'gelo_ceu' : 'castelo_ceu';
    this.objetos.push(this.add.tileSprite(0, 0, this.scale.width * 3, this.scale.height * 3, ceu).setOrigin(0).setScrollFactor(0).setDepth(-30));
    if (tema === 'castelo') {
      this.objetos.push(this.add.image(this.scale.width * 0.75, 110, 'castelo_lua').setScrollFactor(0.05).setDepth(-29));
      this.objetos.push(this.add.tileSprite(0, H * 0.25, W, 256, 'castelo_torres').setOrigin(0).setScrollFactor(0.25, 0.4).setDepth(-28).setAlpha(0.9));
    }
    if (tema === 'torre') {
      for (let i = 0; i < 14; i++) {
        const nuvem = this.add.image(Math.random() * W, Math.random() * H, 'nuvem').setScale(1 + Math.random()).setAlpha(0.7).setScrollFactor(0.3).setDepth(-29);
        this.tweens.add({ targets: nuvem, x: nuvem.x + 120, yoyo: true, repeat: -1, duration: 8000 + i * 500, ease: 'Sine.inOut' });
        this.objetos.push(nuvem);
      }
    }
    if (tema === 'gelo') {
      // neve caindo
      const neve = this.add.particles(0, 0, 'faisca', {
        x: { min: 0, max: this.scale.width * 1.5 }, y: -10, lifespan: 7000, speedY: { min: 30, max: 70 }, speedX: { min: -20, max: 20 },
        scale: { min: 0.15, max: 0.4 }, alpha: 0.8, frequency: 90, tint: 0xffffff,
      }).setScrollFactor(0).setDepth(70);
      this.objetos.push(neve);
    }
    this.objetos.push(this.add.tileSprite(0, 0, W, H, `castelo_fundo_${tema}`).setOrigin(0).setDepth(-20).setAlpha(tema === 'torre' ? 0.55 : 0.85));

    const dados: number[][] = [];
    for (let ty = 0; ty < n.h; ty++) {
      const linha: number[] = [];
      for (let tx = 0; tx < n.w; tx++) {
        const c = n.grade[ty][tx];
        let i = -1;
        // F (parede/chão falso) se parece com pedra de verdade
        if (c === '#' || c === 'F') i = SOLIDOS.has(n.grade[ty - 1]?.[tx] ?? '#') || n.grade[ty - 1]?.[tx] === 'F' ? T.pedra : T.pedraTopo;
        else if (c === '=') i = T.madeira;
        else if (c === '-') i = T.vazada;
        else if (c === '^') i = T.espinho;
        else if (c === 'x') i = T.quebra;
        else if (c === '~') i = T.lava;
        else if (c === 'q') i = T.desmorona;
        else if (c === 'm') i = T.mola;
        else if (c === 'g') i = T.gelo;
        else if (c === 'r') i = T.rachado;
        else if (c === 'k') i = T.cristal;
        else if (c === 'G') { i = T.portao; this.portoes.push({ tx, ty }); }
        else if (c === 'Y' || c === 'N') { i = c === 'Y' ? T.piscaY : T.piscaN; this.piscas.push({ tx, ty, ch: c }); }
        linha.push(i);
      }
      dados.push(linha);
    }
    this.mapa = this.make.tilemap({ data: dados, tileWidth: TILE, tileHeight: TILE });
    const chaveTiles = `castelo_tiles_${tema}`;
    const ts = this.mapa.addTilesetImage(chaveTiles, chaveTiles, TILE, TILE, 0, 0)!;
    this.camada = this.mapa.createLayer(0, ts, 0, 0)!.setDepth(0);
    this.textures.get(chaveTiles).setFilter(Phaser.Textures.FilterMode.NEAREST);

    // objetos do mapa
    for (let ty = 0; ty < n.h; ty++) {
      for (let tx = 0; tx < n.w; tx++) {
        const c = n.grade[ty][tx], x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2, k = chaveTile(tx, ty);
        if (c === 'o') {
          const m = this.add.sprite(x, y, ATLAS, 'coin_anim_f0').setScale(2.6).setDepth(5);
          m.play('coin');
          this.pegaveis.set(k, m);
        } else if (c === 'V') {
          // vida extra do time
          const brilho = this.add.image(0, 0, 'faisca').setScale(2.6).setTint(0xff4081).setBlendMode(Phaser.BlendModes.ADD);
          const cor = this.add.image(0, 0, ATLAS, 'ui_heart_full').setScale(3.2).setTint(0xffd54f);
          const mais = this.add.text(0, -26, '+1', { fontFamily: TXT_FONT, fontSize: '14px', fontStyle: 'bold', color: '#fff59d', stroke: '#1a1033', strokeThickness: 4 }).setOrigin(0.5);
          const vida = this.add.container(x, y, [brilho, cor, mais]).setDepth(5);
          this.tweens.add({ targets: vida, y: y - 6, yoyo: true, repeat: -1, duration: 500, ease: 'Sine.inOut' });
          this.tweens.add({ targets: brilho, scale: 3.4, alpha: 0.5, yoyo: true, repeat: -1, duration: 400 });
          this.pegaveis.set(k, vida);
        } else if (c === '~' && tx % 3 === 0) {
          // brilho da lava
          const g = this.add.image(x, y - 6, 'faisca').setScale(3.5, 2).setTint(0xff6d00).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD).setDepth(1);
          this.tweens.add({ targets: g, alpha: 0.6, yoyo: true, repeat: -1, duration: 500 + (tx % 7) * 60 });
          this.objetos.push(g);
        } else if (c === 'H') {
          const hImg = this.add.image(x, y, ATLAS, 'ui_heart_full').setScale(2.8).setDepth(5);
          this.tweens.add({ targets: hImg, y: y - 6, scale: 3.1, yoyo: true, repeat: -1, duration: 600, ease: 'Sine.inOut' });
          this.pegaveis.set(k, hImg);
        } else if (HAB_DO_TILE[c]) {
          const hab = HABILIDADES[HAB_DO_TILE[c]];
          const luz = this.add.image(0, -50, 'faisca').setScale(3).setTint(0xb388ff).setBlendMode(Phaser.BlendModes.ADD);
          const altar = this.add.image(0, 0, 'castelo_altar').setOrigin(0.5, 1);
          const ic = this.add.text(0, -54, hab.icone, { fontFamily: EMOJI_FONT, fontSize: '30px' }).setOrigin(0.5);
          const nome = this.add.text(0, -84, hab.nome, { fontFamily: TXT_FONT, fontSize: '13px', fontStyle: 'bold', color: '#e1bee7', stroke: '#1a1033', strokeThickness: 4 }).setOrigin(0.5);
          const ct = this.add.container(x, (ty + 1) * TILE, [luz, altar, ic, nome]).setDepth(4);
          this.tweens.add({ targets: ic, y: -62, yoyo: true, repeat: -1, duration: 800, ease: 'Sine.inOut' });
          this.tweens.add({ targets: luz, scale: 3.8, alpha: 0.5, yoyo: true, repeat: -1, duration: 700 });
          ct.setData('hab', HAB_DO_TILE[c]);
          this.altares.set(k, ct);
        } else if (c === 'E') {
          // baú secreto
          const bau = this.add.sprite(x, (ty + 1) * TILE, ATLAS, 'chest_full_open_anim_f0').setOrigin(0.5, 1).setScale(2.4).setDepth(4);
          const brilho = this.add.image(x, y, 'faisca').setScale(3).setTint(0x80deea).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setDepth(3);
          this.tweens.add({ targets: brilho, scale: 3.8, alpha: 0.2, yoyo: true, repeat: -1, duration: 700 });
          bau.setData('brilho', brilho);
          this.objetos.push(brilho);
          this.baus.set(k, bau);
        } else if (c === 'O') {
          // portal 🌀
          const halo = this.add.image(0, 0, 'faisca').setScale(5).setTint(0xb388ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
          const anel = this.add.image(0, 0, 'castelo_portal');
          const ct = this.add.container(x, (ty + 1) * TILE - 28, [halo, anel]).setDepth(4);
          this.tweens.add({ targets: anel, angle: 360, repeat: -1, duration: 2200 });
          this.tweens.add({ targets: halo, scale: 6, alpha: 0.25, yoyo: true, repeat: -1, duration: 800 });
          this.objetos.push(ct);
        } else if (c === 'u') {
          this.botoes.set(k, this.add.image(x, (ty + 1) * TILE, 'castelo_botao').setOrigin(0.5, 1).setDepth(3));
        } else if (c === 'c') {
          const luz = this.add.image(0, -36, 'faisca').setScale(2.4).setTint(0xffb74d).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.15);
          const lant = this.add.image(0, 0, 'castelo_lanterna').setOrigin(0.5, 1);
          const ct = this.add.container(x, (ty + 1) * TILE, [luz, lant]).setDepth(3);
          ct.setData('luz', luz);
          this.lanternas.set(k, ct);
        }
      }
    }
    // serras e plataformas móveis (andam pelo relógio da fase: iguais em todos os aparelhos)
    for (const c of n.coisas) {
      if (c.tipo === 'z' || c.tipo === 'Z') {
        const { x, y } = posSerra(c, this.relogio);
        this.serras.push({ img: this.add.image(x, y, 'castelo_serra').setDepth(25), c, x, y });
      } else if (c.tipo === 'P' || c.tipo === 'L') {
        const { x, y } = posMovel(c, this.relogio);
        const img = this.add.image(x, y, 'castelo_movel').setOrigin(0, 0).setDepth(2);
        this.moveis.push({ tipo: c.tipo, tx: c.tx, ty: c.ty, img, x, y });
      }
    }
    // tochas decorativas nas paredes
    const rng = Phaser.Math.RND;
    rng.sow([`castelo${n.numero}`]);
    for (let i = 0; i < 70; i++) {
      const tx = rng.between(2, n.w - 3), ty = rng.between(2, n.h - 3);
      if (n.grade[ty][tx] !== ' ' || n.grade[ty + 1]?.[tx] !== ' ' || n.grade[ty - 1]?.[tx] !== ' ') continue;
      const chama = this.add.image(tx * TILE + 16, ty * TILE + 10, 'faisca').setTint(0xff9800).setScale(1.1).setBlendMode(Phaser.BlendModes.ADD).setDepth(-15);
      const halo = this.add.image(tx * TILE + 16, ty * TILE + 10, 'faisca').setTint(0xff6f00).setScale(4).setAlpha(0.18).setBlendMode(Phaser.BlendModes.ADD).setDepth(-16);
      const haste = this.add.rectangle(tx * TILE + 16, ty * TILE + 22, 4, 14, 0x4e342e).setDepth(-15);
      this.tweens.add({ targets: chama, scaleY: 1.4, alpha: 0.75, yoyo: true, repeat: -1, duration: 180 + i * 3 });
      this.objetos.push(chama, halo, haste);
    }
    if (this.modo === 'jogador') {
      this.cameras.main.setBounds(0, 0, W, H);
    }
    this.cameras.main.setBackgroundColor(tema === 'torre' ? '#7fb2e5' : tema === 'mina' ? '#05080c' : '#120a26');
    this.ajustarZoom();
    const me = this.room.state.players.get(this.meuId);
    const ini = this.irPendente ?? (me ? { x: me.x, y: me.y } : null);
    this.irPendente = null;
    if (me && ini) { this.fis = new FisicaHeroi(ini.x, ini.y); this.seguro = { x: ini.x, y: ini.y }; this.euPronto = true; }
  }

  private desmontar() {
    this.montado = false;
    this.euPronto = false;
    this.camada?.destroy(); this.mapa?.destroy();
    this.camada = undefined; this.mapa = undefined;
    for (const o of this.objetos) o.destroy();
    for (const m of [this.pegaveis, this.altares, this.lanternas, this.botoes, this.baus]) { for (const o of m.values()) o.destroy(); m.clear(); }
    for (const m of this.moveis) m.img.destroy();
    this.moveis = []; this.piscas = []; this.portoes = []; this.portaoLocal.clear(); this.ultPisca = -1;
    for (const v of this.herois.values()) v.c.destroy();
    for (const v of this.inimigos.values()) v.c.destroy();
    for (const v of this.tiros.values()) v.c.destroy();
    this.herois.clear(); this.inimigos.clear(); this.tiros.clear();
    this.objetos = [];
    this.removidos.clear(); this.nRemovidos = 0; this.minhaLanterna = '';
    for (const sr of this.serras) sr.img.destroy();
    this.serras = []; this.tremendo.clear(); this.caidas.clear();
  }

  /** Aplica no mapa o que já foi pego/quebrado/usado. */
  private sincronizarRemovidos() {
    const lista = this.room.state.removidos;
    while (this.nRemovidos < lista.length) {
      const k: string = lista[this.nRemovidos++];
      this.removidos.add(k);
      const [tx, ty] = k.split(',').map(Number);
      if ('xkr'.includes(this.nivel.grade[ty]?.[tx] ?? '#')) this.camada?.removeTileAt(tx, ty);
      const obj = this.pegaveis.get(k);
      if (obj) { obj.destroy(); this.pegaveis.delete(k); }
    }
  }

  private acenderLanternas() {
    for (const [k, ct] of this.lanternas) {
      const luz = ct.getData('luz') as Phaser.GameObjects.Image;
      this.tweens.killTweensOf(luz);
      if (k === this.minhaLanterna) {
        luz.setAlpha(0.6);
        this.tweens.add({ targets: luz, alpha: 0.9, scale: 3, yoyo: true, repeat: -1, duration: 500 });
      } else luz.setAlpha(0.15).setScale(2.4);
    }
  }

  // ------------------------------------------------------------------ meu herói
  private bloqueado() { return !!document.querySelector('.fundo-modal.bloqueia'); }

  private fisica(dt: number) {
    const me = this.room.state.players.get(this.meuId);
    if (!me || !this.euPronto) return;
    const f = this.fis, c = f.c;
    if (!me.vivo || this.bloqueado()) { c.vx = 0; c.vy = 0; f.agora += dt; return; }
    const hab = this.habilidades();
    // os botões guardam o momento do aperto; a física consome com "buffer"
    if (this.apertou.pular >= 0) { f.apertar('pular'); this.apertou.pular = -9; }
    if (this.apertou.dash >= 0) { f.apertar('dash'); this.apertou.dash = -9; }
    if (this.apertou.especial >= 0) { this.apertou.especial = -9; if (me.cd0 <= 0) this.enviar({ t: 'especial', d: f.olhando }); }
    if (this.apertou.ultimate >= 0) { this.apertou.ultimate = -9; if (me.superCarga >= 3) this.enviar({ t: 'ultimate', d: f.olhando }); }
    f.velMult = String(me.efeitos).includes('invis') ? 1.5 : 1;
    f.passo(dt, this.ctrl, hab, this.solido, this.vazada, { tile: this.tipoTile, moveis: this.passoMoveis() });
    for (const ev of f.eventos) {
      if (ev === 'pouso' || ev === 'pulo2') this.poeira(c.x, c.y);
      if (ev === 'parede') this.poeira(c.x - f.olhando * 10, c.y - 20);
      if (ev === 'dash') this.efeitoDash();
      if (ev === 'mola') { this.poeira(c.x, c.y); this.molaPulou(c.x, c.y); }
      if (ev === 'pisao') this.efeitoDash(0xffab40);
      if (ev === 'impacto') this.impactoPisao();
    }
    this.quebrarAoPassar();
    this.tabuasQueCaem();
    // lugar seguro para voltar se cair nos espinhos
    if (f.chao && this.agora >= this.proxSeguro && this.chaoFirme()) { this.seguro = { x: c.x, y: c.y }; this.proxSeguro = this.agora + 0.25; }
    this.ataques();
    this.perigos();
    this.coletar();
  }

  /** Posição das plataformas móveis neste passo (e quanto andaram desde o anterior). */
  private passoMoveis(): PlataformaMovel[] {
    return this.moveis.map(m => {
      const p = posMovel(m, this.relogio);
      const r = { x: p.x, y: p.y, w: MOVEL.largura, dx: p.x - m.x, dy: p.y - m.y };
      m.x = p.x; m.y = p.y;
      return r;
    });
  }

  /** Atravessou cristal (com Dash) ou chão rachado (com Pisão): quebra na hora aqui e avisa o servidor. */
  private quebrarAoPassar() {
    const c = this.eu;
    for (let ty = Math.floor((c.y - c.h) / TILE); ty <= Math.floor((c.y + 2) / TILE); ty++) {
      for (let tx = Math.floor((c.x - c.w / 2 - 4) / TILE); tx <= Math.floor((c.x + c.w / 2 + 4) / TILE); tx++) {
        const t = tileAtual(this.nivel, this.removidos, tx, ty);
        if (t !== 'k' && t !== 'r') continue;
        if (t === 'k' && !this.fis.dashando) continue;
        if (t === 'r' && !this.fis.pisando) continue;
        this.removidos.add(chaveTile(tx, ty));
        this.camada?.removeTileAt(tx, ty);
        this.enviarUmaVez(`q${tx},${ty}`, { t: 'quebrar', tx, ty }, 500);
        this.efeito({ t: 'quebra', x: tx * TILE + 16, y: ty * TILE + 16, tipo: t === 'k' ? 'cristal' : 'muralha' });
        if (t === 'k') this.cameras.main.shake(90, 0.003);
      }
    }
  }

  /** Pisão chegou no chão: treme a tela e acerta os monstros em volta. */
  private impactoPisao() {
    const c = this.eu;
    this.cameras.main.shake(140, 0.005);
    this.poeira(c.x - 16, c.y); this.poeira(c.x + 16, c.y);
    const anel = this.add.circle(c.x, c.y - 6, 80).setStrokeStyle(4, 0xffab40, 0.9).setDepth(60).setScale(0.2);
    this.tweens.add({ targets: anel, scale: 1, alpha: 0, duration: 260, onComplete: () => anel.destroy() });
    for (const [id, v] of this.inimigos) if (Math.hypot(v.x - c.x, v.y - c.y) < 90 + v.raio) { this.enviar({ t: 'golpe', id }); this.faiscas(v.x, v.y - v.raio); }
  }

  private molaPulou(x: number, y: number) {
    const tx = Math.floor(x / TILE), ty = Math.round(y / TILE);
    const tile = this.camada?.getTileAt(tx, ty);
    if (tile) this.tweens.add({ targets: tile, pixelY: tile.pixelY + 6, yoyo: true, duration: 80 });
  }

  /** Pisando em terra firme: chão sólido bem embaixo do herói (nada de tábua que desmorona, beirada, espinho ou lava por perto). */
  private chaoFirme(): boolean {
    const c = this.eu;
    const ty = Math.round(c.y / TILE);
    const firme = (tx: number) => { const t = tileAtual(this.nivel, this.removidos, tx, ty); return SOLIDOS.has(t) && t !== 'q' && t !== 'm' && t !== 'G' && t !== 'r' && !this.caidas.has(chaveTile(tx, ty)); };
    if (this.fis.sobre >= 0) return false; // em cima de plataforma móvel não é lugar seguro para voltar
    // os dois lados do corpo apoiados em chão firme (não vale ficar meio pendurado na beirada)
    if (!firme(Math.floor((c.x - c.w / 2 + 1) / TILE)) || !firme(Math.floor((c.x + c.w / 2 - 1) / TILE))) return false;
    return !this.tocando('^', 20) && !this.tocando('~', 20);
  }

  /** Algum tile do tipo `ch` encostando no corpo (com margem). */
  private tocando(ch: string, margem = 0): { tx: number; ty: number } | null {
    const c = this.eu;
    const x1 = Math.floor((c.x - c.w / 2 - margem) / TILE), x2 = Math.floor((c.x + c.w / 2 + margem) / TILE);
    const y1 = Math.floor((c.y - c.h) / TILE), y2 = Math.floor((c.y + (margem ? TILE * 0.5 : -1)) / TILE);
    for (let ty = y1; ty <= y2; ty++) for (let tx = x1; tx <= x2; tx++) if (tileAtual(this.nivel, this.removidos, tx, ty) === ch) return { tx, ty };
    return null;
  }

  /** Direção de um tiro: para o mouse (se veio do mouse) ou para a frente/cima/baixo pelos controles. */
  private direcaoTiro(mira: { x: number; y: number } | null) {
    const c = this.eu, ctrl = this.ctrl;
    let dx = this.fis.olhando as number, dy = 0;
    if (mira) {
      dx = mira.x - c.x; dy = mira.y - (c.y - 22);
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      if (Math.abs(dx) > 0.2) this.fis.olhando = dx < 0 ? -1 : 1;
    } else if (ctrl.y < -0.5) { dy = -1; dx = Math.abs(ctrl.x) > 0.3 ? Math.sign(ctrl.x) : 0; }
    else if (ctrl.y > 0.5 && !this.fis.chao) { dy = 1; dx = Math.abs(ctrl.x) > 0.3 ? Math.sign(ctrl.x) : 0; }
    return { dx, dy };
  }

  private ataques() {
    const a = this.agora, c = this.eu, ctrl = this.ctrl;
    const me = this.room.state.players.get(this.meuId);
    const kit = CLASSE_CASTELO[(me?.classe ?? 'mago') as keyof typeof CLASSE_CASTELO] ?? CLASSE_CASTELO.mago;
    const apertouAgora = a - this.apertou.atacar < 0.1;
    // heróis de longe: o ataque normal é um tiro (segurar = continua atirando)
    if (kit.basico.tipo === 'tiro') {
      if ((apertouAgora || ctrl.segurandoAtaque) && a >= this.golpeAte) {
        const mira = apertouAgora ? this.miraGolpe : ctrl.mouse ?? null;
        this.apertou.atacar = -9;
        this.miraGolpe = null;
        this.golpeAte = a + kit.basico.recarga;
        const { dx, dy } = this.direcaoTiro(mira);
        this.enviar({ t: 'tiro', dx, dy, tipo: 'basico' });
      }
    } else if (apertouAgora && a >= this.golpeAte) {
      this.apertou.atacar = -9;
      this.golpeAte = a + kit.basico.recarga;
      let caixa: { x1: number; y1: number; x2: number; y2: number }, ang: number;
      let baixo = ctrl.y > 0.5 && !this.fis.chao, cima = ctrl.y < -0.5;
      if (this.miraGolpe) {
        // com o mouse: golpeia para o lado do ponteiro (em cima, embaixo ou na frente)
        const dx = this.miraGolpe.x - c.x, dy = this.miraGolpe.y - (c.y - c.h / 2);
        cima = dy < -Math.abs(dx) * 1.2;
        baixo = !this.fis.chao && dy > Math.abs(dx) * 1.2;
        if (!cima && !baixo) this.fis.olhando = dx < 0 ? -1 : 1;
        this.miraGolpe = null;
      }
      if (cima) { caixa = { x1: c.x - 30, y1: c.y - c.h - 60, x2: c.x + 30, y2: c.y - c.h + 6 }; ang = -Math.PI / 2; }
      else if (baixo) { caixa = { x1: c.x - 30, y1: c.y - 6, x2: c.x + 30, y2: c.y + 58 }; ang = Math.PI / 2; }
      else {
        const x0 = c.x + this.fis.olhando * 6, x1 = c.x + this.fis.olhando * 70;
        caixa = { x1: Math.min(x0, x1), y1: c.y - c.h - 6, x2: Math.max(x0, x1), y2: c.y + 2 }; ang = this.fis.olhando > 0 ? 0 : Math.PI;
      }
      const corte = this.add.image((caixa.x1 + caixa.x2) / 2, (caixa.y1 + caixa.y2) / 2, 'corte').setRotation(ang).setScale(1.3).setDepth(60);
      this.tweens.add({ targets: corte, alpha: 0, scale: 1.6, duration: 140, onComplete: () => corte.destroy() });
      let acertou = false;
      for (const [id, v] of this.inimigos) {
        const ex1 = v.x - v.raio, ex2 = v.x + v.raio, ey1 = v.y - v.raio * 2.2, ey2 = v.y;
        if (caixa.x1 < ex2 && caixa.x2 > ex1 && caixa.y1 < ey2 && caixa.y2 > ey1) { this.enviar({ t: 'golpe', id }); acertou = true; this.faiscas(v.x, v.y - v.raio); }
      }
      // paredes que quebram
      for (let ty = Math.floor(caixa.y1 / TILE); ty <= Math.floor(caixa.y2 / TILE); ty++) {
        for (let tx = Math.floor(caixa.x1 / TILE); tx <= Math.floor(caixa.x2 / TILE); tx++) {
          const t = tileAtual(this.nivel, this.removidos, tx, ty);
          if (t === 'x') { this.enviarUmaVez(`x${tx},${ty}`, { t: 'quebrar', tx, ty }, 500); acertou = true; }
          if (baixo && t === '^') acertou = true; // quicar nos espinhos, como num pula-pula
        }
      }
      if (baixo && acertou) this.fis.quicar(false);
      if (!baixo && !cima && acertou && !this.fis.chao) c.vx = -this.fis.olhando * 120;
    }
    // magia (clique direito): recarga curta, mostrada no botão
    if (a - this.apertou.atirar < 0.1) {
      this.apertou.atirar = -9;
      const mira = this.miraTiro;
      this.miraTiro = null;
      if ((me?.cd1 ?? 0) <= 0) {
        const { dx, dy } = this.direcaoTiro(mira);
        this.enviar({ t: 'tiro', dx, dy, tipo: 'magia' });
      }
    }
  }

  /** Escudo (meu ou de um guerreiro perto) ou Passo das Sombras: não levo dano. */
  private blindado() {
    const st = this.room.state;
    const me = st.players.get(this.meuId);
    if (!me) return false;
    if (/escudo|invis/.test(me.efeitos)) return true;
    let perto = false;
    st.players.forEach((q: any) => { if (q.id !== this.meuId && q.vivo && q.efeitos.includes('escudo') && Math.hypot(q.x - this.eu.x, q.y - this.eu.y) < 130) perto = true; });
    return perto;
  }

  private ferir(kx: number) {
    if (this.blindado()) return;
    this.invulAte = this.agora + 1.2;
    this.enviar({ t: 'ferido' });
    // só um empurrãozinho: o herói pisca e continua no controle — e NÃO perde a subida do pulo
    // (antes a velocidade virava um pulinho fraco e parecia que o 2º pulo tinha sumido)
    this.fis.empurrar(kx * 80, Math.min(this.eu.vy, -140), 0.06);
    this.cameras.main.shake(80, 0.002);
  }

  /** Tábuas que desmoronam: tremem quando alguém pisa, caem e voltam depois de um tempo. */
  private tabuasQueCaem() {
    const a = this.agora, c = this.eu;
    if (this.fis.chao) {
      const ty = Math.round(c.y / TILE);
      for (let tx = Math.floor((c.x - c.w / 2) / TILE); tx <= Math.floor((c.x + c.w / 2) / TILE); tx++) {
        const k = chaveTile(tx, ty);
        if (tileEm(this.nivel, tx, ty) !== 'q' || this.tremendo.has(k) || this.caidas.has(k)) continue;
        this.tremendo.set(k, a + 0.45);
        const tile = this.camada?.getTileAt(tx, ty);
        if (tile) this.tweens.add({ targets: tile, pixelX: tile.pixelX + 2, yoyo: true, repeat: 4, duration: 45 });
      }
    }
    for (const [k, quando] of this.tremendo) {
      if (a < quando) continue;
      this.tremendo.delete(k);
      this.caidas.set(k, a + 3);
      const [tx, ty] = k.split(',').map(Number);
      this.camada?.removeTileAt(tx, ty);
      this.poeira(tx * TILE + 16, ty * TILE + 8);
    }
    for (const [k, volta] of this.caidas) {
      if (a < volta) continue;
      const [tx, ty] = k.split(',').map(Number);
      // não volta "em cima" de alguém
      if (Math.abs(c.x - (tx * TILE + 16)) < 26 && c.y > ty * TILE && c.y - c.h < (ty + 1) * TILE) continue;
      this.caidas.delete(k);
      this.camada?.putTileAt(T.desmorona, tx, ty);
    }
  }

  private atualizarSerras() {
    for (const sr of this.serras) {
      const p = posSerra(sr.c, this.relogio);
      sr.x = p.x; sr.y = p.y;
      sr.img.setPosition(sr.x, sr.y).setRotation(this.agora * 9);
    }
    for (const m of this.moveis) { const p = posMovel(m, this.relogio); m.x = p.x; m.y = p.y; }
    for (const m of this.moveis) m.img.setPosition(m.x, m.y);
  }

  /** Blocos que piscam, portões, botões e baús (desenho). */
  private atualizarObjetos() {
    const fase = Math.floor(this.relogio / 2);
    if (fase !== this.ultPisca && this.camada) {
      this.ultPisca = fase;
      for (const b of this.piscas) {
        const t = this.camada.getTileAt(b.tx, b.ty);
        if (t) t.setAlpha(piscaAtivo(b.ch, this.relogio) ? 1 : 0.22);
      }
    }
    // aviso de que vai trocar (pisca nos últimos 0,4s)
    const quase = this.relogio % 2 > 1.6;
    if (this.camada) for (const b of this.piscas) {
      const t = this.camada.getTileAt(b.tx, b.ty);
      if (t && piscaAtivo(b.ch, this.relogio)) t.setAlpha(quase && Math.floor(this.relogio * 10) % 2 ? 0.55 : 1);
    }
    for (const g of this.portoes) {
      const t = this.camada?.getTileAt(g.tx, g.ty);
      if (t) t.setAlpha(this.portaoAberto(g.tx, g.ty) ? 0.18 : 1);
    }
    for (const [k, img] of this.botoes) {
      const [tx, ty] = k.split(',').map(Number);
      img.setScale(1, this.portaoAberto(tx, ty) ? 0.5 : 1);
    }
    const abertos = new Set(String(this.room.state.segredos || '').split(';').filter(Boolean));
    for (const [k, bau] of this.baus) {
      const [tx, ty] = k.split(',').map(Number);
      const aberto = abertos.has(chaveSegredo(this.nivel.numero, tx, ty));
      if (aberto && bau.frame.name !== 'chest_empty_open_anim_f2') {
        bau.setFrame('chest_empty_open_anim_f2').setAlpha(0.7);
        (bau.getData('brilho') as Phaser.GameObjects.Image)?.setVisible(false);
      }
    }
  }

  private perigos() {
    const a = this.agora, c = this.eu;
    if (this.tocando('~')) {
      // lava: derruba na hora (custa uma vida do time)
      this.enviarUmaVez('lava', { t: 'lava' }, 2500);
      return;
    }
    if (a >= this.invulAte) {
      for (const sr of this.serras) {
        if (Math.hypot(sr.x - c.x, sr.y - (c.y - c.h / 2)) < 30) { this.ferir(c.x < sr.x ? -1 : 1); break; }
      }
    }
    if (this.tocando('^')) {
      if (a >= this.invulAte) { this.enviar({ t: 'ferido' }); this.invulAte = a + 1.2; this.cameras.main.shake(80, 0.002); }
      this.fis.ir(this.seguro.x, this.seguro.y);
      return;
    }
    for (const [id, v] of this.inimigos) {
      const ex1 = v.x - v.raio * 0.8, ex2 = v.x + v.raio * 0.8, ey1 = v.y - v.raio * 2, ey2 = v.y;
      if (c.x + c.w / 2 < ex1 || c.x - c.w / 2 > ex2 || c.y < ey1 || c.y - c.h > ey2) continue;
      // pisar no espinhento machuca (e joga para cima)
      if (v.tipo === 'e' && c.vy > 60 && c.y - ey1 < 16) {
        if (a >= this.invulAte) this.ferir(c.x < v.x ? -1 : 1);
        this.fis.quicar(false);
        continue;
      }
      // pisão: caindo por cima do inimigo
      if (c.vy > 60 && c.y - ey1 < 16) {
        this.enviar({ t: 'golpe', id });
        this.fis.quicar(this.ctrl.segurandoPulo);
        this.faiscas(v.x, ey1);
        continue;
      }
      if (a >= this.invulAte) this.ferir(c.x < v.x ? -1 : 1);
    }
    if (a >= this.invulAte) {
      this.room.state.projs.forEach((p: any, id: string) => {
        if (!p.inimigo || a < this.invulAte) return;
        const v = this.tiros.get(id);
        const px = v?.x ?? p.x, py = v?.y ?? p.y;
        if (Math.abs(px - c.x) < c.w / 2 + p.raio && py > c.y - c.h - p.raio && py < c.y + p.raio) this.ferir(c.x < px ? -1 : 1);
      });
    }
  }

  private coletar() {
    for (const ch of ['o', 'H', 'V']) {
      const t = this.tocando(ch, 4);
      if (t) this.enviarUmaVez(`p${t.tx},${t.ty}`, { t: 'pegar', tx: t.tx, ty: t.ty }, 1000);
    }
    const hab = this.habilidades();
    for (const ch of ['A', 'B', 'C', 'D']) {
      const t = this.tocando(ch, 4);
      if (t && !hab.has(HAB_DO_TILE[ch])) this.enviarUmaVez(`a${t.tx},${t.ty}`, { t: 'altar', tx: t.tx, ty: t.ty }, 3500);
    }
    const l = this.tocando('c', 4);
    if (l && chaveTile(l.tx, l.ty) !== this.minhaLanterna) this.enviarUmaVez(`c${l.tx},${l.ty}`, { t: 'check', tx: l.tx, ty: l.ty }, 1500);
    // baú secreto (ainda fechado)
    const b = this.tocando('E', 4);
    if (b) {
      const abertos = String(this.room.state.segredos || '');
      if (!abertos.split(';').includes(chaveSegredo(this.nivel.numero, b.tx, b.ty))) this.enviarUmaVez(`e${b.tx},${b.ty}`, { t: 'bau', tx: b.tx, ty: b.ty }, 3500);
    }
    // portal 🌀: descobre a fase secreta ou sai dela
    const o = this.tocando('O', 4);
    if (o) this.enviarUmaVez(`o${o.tx},${o.ty}`, { t: 'portal', tx: o.tx, ty: o.ty }, 2500);
    // botão: abre os portões da sala (já abre aqui, sem esperar o servidor)
    const u = this.tocando('u', 2);
    if (u) {
      this.portaoLocal.set(salaDoTile(u.tx, u.ty), this.relogio + PORTAO_ABERTO_S);
      this.enviarUmaVez('botao', { t: 'botao', tx: u.tx, ty: u.ty }, 300);
    }
  }

  // ------------------------------------------------------------------ desenho
  private animDoEstado(sprite: string, estado: string) {
    return animDe(this, sprite, estado === 'correndo' || estado === 'dash');
  }

  private criarHeroi(p: any): HeroiVis {
    const sprite = CLASSES[p.classe as ClassId]?.sprite ?? 'wizzard_m';
    const corpo = this.add.sprite(0, 0, ATLAS).setOrigin(0.5, 1).setScale(ALTURA_HEROI / alturaQuadro(this, sprite));
    corpo.play(animDe(this, sprite, false));
    const pe = this.add.ellipse(0, -1, 28, 8, Phaser.Display.Color.HexStringToColor(p.cor).color, 0.6);
    const nome = this.add.text(0, -ALTURA_HEROI - 12, p.nome, { fontFamily: TXT_FONT, fontSize: '13px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 4 }).setOrigin(0.5);
    const bolha = this.add.circle(0, -ALTURA_HEROI / 2, ALTURA_HEROI * 0.75, 0x64b5f6, 0.18).setStrokeStyle(3, 0x90caf9, 0.9).setVisible(false);
    this.tweens.add({ targets: bolha, scale: 1.08, yoyo: true, repeat: -1, duration: 400 });
    const coroa = this.add.text(0, -ALTURA_HEROI - 2, '👑', { fontFamily: EMOJI_FONT, fontSize: '18px' }).setOrigin(0.5, 1).setVisible(false);
    const c = this.add.container(p.x, p.y, [pe, corpo, bolha, coroa, nome]).setDepth(p.id === this.meuId ? 40 : 30);
    return { c, corpo, nome, bolha, coroa, x: p.x, y: p.y, classe: p.classe, visto: true };
  }

  private desenharHerois(dt: number) {
    const st = this.room.state;
    for (const v of this.herois.values()) v.visto = false;
    st.players.forEach((p: any, id: string) => {
      let v = this.herois.get(id);
      if (!v) { v = this.criarHeroi(p); this.herois.set(id, v); }
      v.visto = true;
      const sprite = CLASSES[p.classe as ClassId]?.sprite ?? 'wizzard_m';
      const eu = id === this.meuId && this.modo === 'jogador';
      let estado: string;
      if (eu) {
        v.x = this.eu.x; v.y = this.eu.y;
        estado = this.fis.dashando ? 'dash' : this.fis.deslizando ? 'parede' : !this.fis.chao ? (this.eu.vy < 0 ? 'pulo' : 'queda') : Math.abs(this.eu.vx) > 20 ? 'correndo' : 'parado';
        v.corpo.setFlipX(this.fis.olhando < 0);
        const piscando = this.agora < this.invulAte && Math.floor(this.agora * 12) % 2 === 0;
        v.c.setAlpha(piscando ? 0.35 : 1);
        if (this.agora >= this.proxEnvio && p.vivo && !this.irPendente && (st.fase || 1) === this.faseMontada) {
          this.proxEnvio = this.agora + 0.05;
          this.enviar({ t: 'pos', x: Math.round(this.eu.x), y: Math.round(this.eu.y), a: estado, d: this.fis.olhando });
        }
      } else {
        const k = Math.min(1, dt * 15);
        if (Math.hypot(p.x - v.x, p.y - v.y) > 400) { v.x = p.x; v.y = p.y; }
        v.x += (p.x - v.x) * k; v.y += (p.y - v.y) * k;
        estado = p.anim;
        v.corpo.setFlipX(p.dirX < 0);
        v.c.setAlpha(1);
      }
      const ef = String(p.efeitos);
      v.bolha.setVisible(ef.includes('escudo'));
      v.coroa.setVisible(!!p.coroa);
      v.nome.setY(p.coroa ? -ALTURA_HEROI - 28 : -ALTURA_HEROI - 12);
      if (ef.includes('invis')) { v.corpo.setTint(0x5e35b1); v.c.setAlpha(Math.min(v.c.alpha, 0.55)); } else if (v.corpo.isTinted) v.corpo.clearTint();
      const anim = this.animDoEstado(sprite, estado);
      if (v.corpo.anims.currentAnim?.key !== anim) v.corpo.play(anim);
      v.corpo.setAngle(estado === 'dash' ? (v.corpo.flipX ? -12 : 12) : 0);
      v.corpo.setScale((ALTURA_HEROI / alturaQuadro(this, sprite)) * (estado === 'pulo' ? 1.04 : 1), (ALTURA_HEROI / alturaQuadro(this, sprite)) * (estado === 'pulo' ? 1.06 : estado === 'queda' ? 0.97 : 1));
      v.c.setPosition(v.x, v.y).setVisible(p.vivo);
    });
    for (const [id, v] of this.herois) if (!v.visto) { v.c.destroy(); this.herois.delete(id); }
  }

  private desenharInimigos(dt: number) {
    for (const v of this.inimigos.values()) v.visto = false;
    this.room.state.monsters.forEach((m: any, id: string) => {
      let v = this.inimigos.get(id);
      if (!v) {
        const esc = (m.raio * (m.chefe ? 2.8 : 2.4)) / alturaQuadro(this, m.sprite);
        const corpo = this.add.sprite(0, 0, ATLAS).setOrigin(0.5, 1).setScale(esc);
        corpo.play(animDe(this, m.sprite, true));
        if (m.tint !== 0xffffff) corpo.setTint(m.tint);
        const vida = this.add.graphics();
        const filhos: Phaser.GameObjects.GameObject[] = [corpo, vida];
        if (m.chefe) {
          filhos.unshift(this.add.ellipse(0, 0, m.raio * 3, m.raio * 0.8, 0xff3355, 0.3));
          const aura = this.auraDoChefe(m.raio);
          if (aura) filhos.unshift(aura);
        }
        const c = this.add.container(m.x, m.y, filhos).setDepth(20);
        v = { c, corpo, vida, x: m.x, y: m.y, raio: m.raio, visto: true, ultVida: m.vida, rastro: m.vida / Math.max(1, m.vidaMax), rastroEspera: 0, flashAte: 0, tipo: m.tipo };
        this.inimigos.set(id, v);
      }
      v.visto = true;
      const k = Math.min(1, dt * 14);
      if (Math.hypot(m.x - v.x, m.y - v.y) > 260) { v.x = m.x; v.y = m.y; } // teleporte: aparece direto
      const dx = m.x - v.x;
      v.x += dx * k; v.y += (m.y - v.y) * k;
      if (Math.abs(dx) > 0.3) v.corpo.setFlipX(dx < 0);
      v.c.setPosition(v.x, v.y);
      if (m.vida < v.ultVida) {
        // flash branco do impacto; o rastro laranja da barra espera um instante antes de descer
        v.flashAte = this.time.now + 90;
        v.rastroEspera = this.time.now + 380;
      }
      v.ultVida = m.vida;
      const pisca = this.time.now < v.flashAte;
      if (pisca) v.corpo.setTintFill(0xffffff);
      else if (v.corpo.tintFill && !String(m.efeitos).includes('prep')) { if (m.tint !== 0xffffff) v.corpo.setTint(m.tint); else v.corpo.clearTint(); }
      const congelado = String(m.efeitos).includes('congelado');
      if (congelado !== !!v.corpo.getData('gelo')) {
        v.corpo.setData('gelo', congelado);
        if (congelado) { v.corpo.setTint(0x9be7ff); v.corpo.anims.pause(); }
        else { if (m.tint !== 0xffffff) v.corpo.setTint(m.tint); else v.corpo.clearTint(); v.corpo.anims.resume(); }
      }
      // chefão avisando um ataque (pisca vermelho), tonto (balança) ou sumindo (teleporte)
      if (m.chefe) {
        const ef2 = String(m.efeitos);
        const prep = ef2.includes('prep'), tonto = ef2.includes('tonto'), sumindo = ef2.includes('sumindo');
        if (prep && Math.floor(this.agora * 10) % 2 === 0) v.corpo.setTintFill(0xff5252);
        else if (!congelado && v.corpo.tintFill && this.time.now >= v.flashAte) { if (m.tint !== 0xffffff) v.corpo.setTint(m.tint); else v.corpo.clearTint(); }
        v.corpo.setAngle(tonto ? Math.sin(this.agora * 18) * 8 : 0);
        v.c.setAlpha(sumindo ? 0.25 + 0.2 * Math.sin(this.agora * 30) : 1);
        let estrelas = v.c.getData('tonto') as Phaser.GameObjects.Text | undefined;
        if (tonto && !estrelas) {
          estrelas = this.add.text(0, -m.raio * 2.9, '💫', { fontFamily: EMOJI_FONT, fontSize: '26px' }).setOrigin(0.5);
          v.c.add(estrelas); v.c.setData('tonto', estrelas);
        }
        estrelas?.setVisible(tonto);
      }
      v.vida.clear();
      const frac = Math.max(0, m.vida / Math.max(1, m.vidaMax));
      if (this.time.now >= v.rastroEspera) v.rastro = Math.max(frac, v.rastro - dt * 1.4);
      if (frac > v.rastro) v.rastro = frac;
      if (m.vida < m.vidaMax && !m.chefe) {
        const larg = Math.max(30, m.raio * 2.2), y = -m.raio * 2.7;
        v.vida.fillStyle(0x000000, 0.7).fillRect(-larg / 2 - 2, y - 2, larg + 4, 8);
        v.vida.fillStyle(0xffa726).fillRect(-larg / 2, y, larg * v.rastro, 4); // quanto caiu (laranja)
        v.vida.fillStyle(pisca ? 0xffffff : 0xff3d5a).fillRect(-larg / 2, y, larg * frac, 4);
      }
    });
    for (const [id, v] of this.inimigos) if (!v.visto) { v.c.destroy(); this.inimigos.delete(id); }
  }

  /** Aura de cada chefão, combinando com o nome: vento girando em volta do Senhor dos Ventos, fumaça escura no Lorde das Sombras. */
  private auraDoChefe(raio: number): Phaser.GameObjects.GameObject | null {
    const padrao = this.nivel.fase.chefe.padrao;
    if (padrao === 'ventos') {
      return this.add.particles(0, -raio * 1.4, 'faisca', {
        emitZone: { type: 'edge', source: new Phaser.Geom.Circle(0, 0, raio * 1.6), quantity: 24 } as any,
        lifespan: 700, speed: { min: 20, max: 60 }, scaleX: 1.6, scaleY: 0.25, rotate: { start: 0, end: 180 },
        alpha: { start: 0.7, end: 0 }, frequency: 50, tint: [0xffffff, 0xb3e5fc],
      });
    }
    if (padrao === 'sombras') {
      return this.add.particles(0, -raio * 0.6, 'faisca', {
        x: { min: -raio * 1.2, max: raio * 1.2 }, lifespan: 1100, speedY: { min: -70, max: -30 }, speedX: { min: -15, max: 15 },
        scale: { start: 1.4, end: 0.2 }, alpha: { start: 0.55, end: 0 }, frequency: 45, tint: [0x311b92, 0x4a148c, 0x12002b],
      });
    }
    return null;
  }

  private desenharTiros(dt: number) {
    for (const v of this.tiros.values()) v.visto = false;
    this.room.state.projs.forEach((p: any, id: string) => {
      let v = this.tiros.get(id);
      if (!v) {
        const vis = visualProjetil(this, p);
        const c = this.add.container(p.x, p.y, vis.filhos).setDepth(50);
        v = { c, giro: vis.giro, x: p.x, y: p.y, vx: p.vx, vy: p.vy, visto: true };
        this.tiros.set(id, v);
      }
      v.visto = true;
      v.x += v.vx * dt; v.y += v.vy * dt;
      v.x += (p.x - v.x) * 0.3; v.y += (p.y - v.y) * 0.3;
      v.c.setPosition(v.x, v.y);
      if (v.giro) v.giro.rotation += dt * 14;
    });
    for (const [id, v] of this.tiros) if (!v.visto) { v.c.destroy(); this.tiros.delete(id); }
  }

  private desenharMiraToque() {
    if (!this.setaMira) this.setaMira = this.add.graphics().setDepth(70);
    const g = this.setaMira;
    g.clear();
    const d = this.miraToque;
    if (!d || this.modo !== 'jogador') return;
    const x0 = this.eu.x, y0 = this.eu.y - 22;
    const x1 = x0 + d.x * 130, y1 = y0 + d.y * 130;
    g.lineStyle(8, 0xffffff, 0.25).lineBetween(x0, y0, x1, y1);
    g.lineStyle(3, 0xffe066, 0.95).lineBetween(x0, y0, x1, y1);
    const a = Math.atan2(d.y, d.x);
    g.fillStyle(0xffe066, 0.95).fillTriangle(x1 + Math.cos(a) * 14, y1 + Math.sin(a) * 14,
      x1 + Math.cos(a + 2.4) * 12, y1 + Math.sin(a + 2.4) * 12, x1 + Math.cos(a - 2.4) * 12, y1 + Math.sin(a - 2.4) * 12);
  }

  private desenharAltares() {
    const hab = this.habilidades();
    for (const ct of this.altares.values()) ct.setAlpha(hab.has(ct.getData('hab')) ? 0.35 : 1);
  }

  private camera(dt: number) {
    const cam = this.cameras.main;
    if (this.modo === 'jogador') {
      const alvoX = this.eu.x + this.fis.olhando * 60 - cam.width / 2, alvoY = this.eu.y - 60 - cam.height / 2;
      const longe = Math.hypot(alvoX - cam.scrollX, alvoY - cam.scrollY) > 700;
      const k = longe ? 1 : 1 - Math.exp(-dt * 8); // suave e igual em qualquer FPS
      cam.scrollX += (alvoX - cam.scrollX) * k;
      cam.scrollY += (alvoY - cam.scrollY) * k;
      return;
    }
    // telão: enquadra todos os heróis
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const v of this.herois.values()) { if (!v.c.visible) continue; x1 = Math.min(x1, v.x); x2 = Math.max(x2, v.x); y1 = Math.min(y1, v.y); y2 = Math.max(y2, v.y); }
    if (!Number.isFinite(x1)) return;
    const lateral = this.scale.width > 900 ? 330 : 0;
    const larg = Math.max(SALA_W * TILE * 0.8, x2 - x1 + 400), alt = Math.max(SALA_H * TILE * 0.8, y2 - y1 + 300);
    const z = Math.min((this.scale.width - lateral) / larg, this.scale.height / alt);
    cam.setZoom(cam.zoom + (z - cam.zoom) * 0.05);
    cam.centerOn((x1 + x2) / 2 + lateral / 2 / cam.zoom, (y1 + y2) / 2 - 40);
  }

  /** Mostra a barra do chefão quando alguém está na sala dele. */
  chefeVisivel(): boolean {
    const c = this.nivel.fase.salaChefe;
    const x1 = c.cx * SALA_W * TILE, y1 = c.cy * SALA_H * TILE, x2 = x1 + SALA_W * TILE, y2 = y1 + SALA_H * TILE;
    const dentro = (x: number, y: number) => x > x1 && x < x2 && y > y1 && y < y2;
    return dentro(this.eu.x, this.eu.y) || [...this.herois.values()].some(v => dentro(v.x, v.y));
  }

  // ------------------------------------------------------------------ efeitos
  private poeira(x: number, y: number) {
    const em = this.add.particles(x, y, 'faisca', { speed: { min: 20, max: 80 }, angle: { min: 200, max: 340 }, lifespan: 300, scale: { start: 0.5, end: 0 }, alpha: { start: 0.6, end: 0 }, tint: 0xd7ccc8, emitting: false }).setDepth(45);
    em.explode(6);
    this.time.delayedCall(400, () => em.destroy());
  }

  private faiscas(x: number, y: number) {
    const em = this.add.particles(x, y, 'estrela', { speed: { min: 80, max: 200 }, lifespan: 300, scale: { start: 0.4, end: 0 }, tint: 0xffffff, emitting: false }).setDepth(60);
    em.explode(6);
    this.time.delayedCall(400, () => em.destroy());
  }

  /**
   * Impacto num monstro (estilo anime): número laranja que salta, faísca e anel no ponto do golpe,
   * o monstro é empurrado (pelo servidor) e, se fui EU quem bateu, o mundo congela por um instante.
   */
  private impacto(alvo: string, dano: number, meu: boolean) {
    const v = this.inimigos.get(alvo);
    const m = this.room.state.monsters.get(alvo);
    const x = v?.x ?? m?.x ?? 0, y = (v?.y ?? m?.y ?? 0) - (v?.raio ?? 14) * 1.1;
    if (!v && !m) return;
    const chefe = !!m?.chefe;
    // número do dano: salta grande, laranja, e some subindo
    const n = this.add.text(x + (Math.random() - 0.5) * 16, y - (v?.raio ?? 14), `${dano}`, {
      fontFamily: TXT_FONT, fontSize: chefe ? '30px' : '24px', fontStyle: 'bold', color: '#ffab40', stroke: '#3a1300', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(92).setScale(0.4);
    this.tweens.add({ targets: n, scale: 1.25, duration: 90, ease: 'Back.out', yoyo: false, onComplete: () => {
      this.tweens.add({ targets: n, scale: 1, y: n.y - 34, alpha: 0, delay: 260, duration: 520, onComplete: () => n.destroy() });
    } });
    // faísca + anel de impacto
    const fa = this.add.particles(x, y, 'estrela', { speed: { min: 140, max: 320 }, lifespan: 260, scale: { start: 0.6, end: 0 }, tint: [0xffffff, 0xffe082, 0xffab40], emitting: false }).setDepth(91);
    fa.explode(chefe ? 12 : 9);
    this.time.delayedCall(360, () => fa.destroy());
    const clarao = this.add.image(x, y, 'faisca').setScale(chefe ? 3.4 : 2.4).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setDepth(90);
    this.tweens.add({ targets: clarao, scale: 0.5, alpha: 0, duration: 140, onComplete: () => clarao.destroy() });
    const anel = this.add.circle(x, y, chefe ? 44 : 30).setStrokeStyle(4, 0xffe082, 1).setDepth(90).setScale(0.25);
    this.tweens.add({ targets: anel, scale: 1, alpha: 0, duration: 220, ease: 'Cubic.out', onComplete: () => anel.destroy() });
    // congelada de impacto (só no aparelho de quem bateu) + tremidinha
    if (meu) {
      const morreu = (m?.vida ?? 1) <= 0;
      this.paradaAte = this.time.now + (chefe || morreu ? 95 : 65);
      this.cameras.main.shake(70, chefe ? 0.004 : 0.0025);
    }
  }

  /** Rajada de vento: riscos atravessando a tela na direção do vento. */
  private efeitoVento(vx: number, dur: number) {
    const w = this.scale.width, h = this.scale.height;
    const em = this.add.particles(vx > 0 ? -20 : w + 20, 0, 'faisca', {
      y: { min: 0, max: h }, speedX: vx * 3, lifespan: (w / Math.abs(vx * 3)) * 1000, scaleX: 3, scaleY: 0.15,
      alpha: { start: 0.6, end: 0 }, frequency: 30, tint: 0xe1f5fe,
    }).setScrollFactor(0).setDepth(75);
    this.time.delayedCall(dur * 1000, () => em.stop());
    this.time.delayedCall(dur * 1000 + 3000, () => em.destroy());
  }

  private efeitoDash(cor = 0x80deea) {
    const me = this.herois.get(this.meuId);
    if (!me) return;
    for (let i = 0; i < 4; i++) {
      this.time.delayedCall(i * 35, () => {
        const f = this.add.sprite(this.eu.x, this.eu.y, ATLAS, me.corpo.frame.name).setOrigin(0.5, 1).setScale(me.corpo.scaleX, me.corpo.scaleY)
          .setFlipX(me.corpo.flipX).setTintFill(cor).setAlpha(0.5).setDepth(35);
        this.tweens.add({ targets: f, alpha: 0, duration: 220, onComplete: () => f.destroy() });
      });
    }
  }

  efeito(f: FxMsg) {
    const texto = (x: number, y: number, t: string, cor: string) => {
      const o = this.add.text(x, y, t, { fontFamily: TXT_FONT, fontSize: '18px', fontStyle: 'bold', color: cor, stroke: '#1a1033', strokeThickness: 5 }).setOrigin(0.5).setDepth(90);
      this.tweens.add({ targets: o, y: y - 40, alpha: 0, duration: 900, onComplete: () => o.destroy() });
    };
    const explode = (x: number, y: number, tex: string, cor: number, n: number, vel = 180) => {
      const em = this.add.particles(x, y, tex, { speed: { min: vel * 0.3, max: vel }, lifespan: 500, scale: { start: 0.7, end: 0 }, alpha: { start: 1, end: 0 }, tint: cor, emitting: false }).setDepth(80);
      em.explode(n);
      this.time.delayedCall(600, () => em.destroy());
    };
    switch (f.t) {
      case 'dano': {
        if (!f.alvo) { texto(f.x, f.y, f.cura ? `+${f.v}` : `${f.v}`, f.cura ? '#7dffb0' : '#fff3a0'); break; }
        this.impacto(f.alvo, f.v, f.por === this.meuId && this.modo === 'jogador');
        break;
      }
      case 'queda': explode(f.x, f.y, 'faisca', 0xdddddd, 12); explode(f.x, f.y, 'estrela', 0xffe066, 6); break;
      case 'moedas': texto(f.x, f.y, `+${f.v} 🪙`, '#ffe066'); explode(f.x, f.y, 'estrela', 0xffd54f, 5, 120); break;
      case 'levelup': texto(f.x, f.y, f.texto, '#ffe066'); break;
      case 'cura': explode(f.x, f.y, 'estrela', 0x69f0ae, 12, 120); break;
      case 'quebra': explode(f.x, f.y, 'quadrado', 0x7c6fa3, 18, 240); break;
      case 'explosao': {
        // tamanho do efeito proporcional à explosão; só as grandes e perto de mim tremem a tela (de leve)
        explode(f.x, f.y, 'faisca', f.cor, Math.round(Math.min(24, 6 + f.r / 10)), Math.min(320, f.r * 1.4));
        const anel = this.add.circle(f.x, f.y, f.r).setStrokeStyle(4, f.cor, 0.8).setDepth(80).setScale(0.2);
        this.tweens.add({ targets: anel, scale: 1, alpha: 0, duration: 300, onComplete: () => anel.destroy() });
        const perto = this.modo === 'jogador' && Math.hypot(this.eu.x - f.x, this.eu.y - f.y) < 450;
        if (f.r >= 150 && perto) this.cameras.main.shake(120, 0.002);
        break;
      }
      case 'banner': banner(f.texto, f.sub); break;
      case 'alerta': {
        // aviso do ataque do chefão: círculo ou coluna piscando até a hora do golpe
        const forma = f.h
          ? this.add.rectangle(f.x, f.y, f.r * 2, f.h, f.cor, 0.22).setOrigin(0.5, 0).setStrokeStyle(2, f.cor, 0.7)
          : this.add.circle(f.x, f.y, f.r, f.cor, 0.18).setStrokeStyle(3, f.cor, 0.9);
        forma.setDepth(15);
        this.tweens.add({ targets: forma, alpha: 0.35, yoyo: true, repeat: -1, duration: 110 });
        this.time.delayedCall(f.dur * 1000, () => forma.destroy());
        break;
      }
    }
  }

  update(_t: number, dtMs: number) {
    const st = this.room?.state;
    const ativo = st?.etapa === 'castelo' && !st.mapaAberto;
    if (!ativo) {
      if (this.montado) this.desmontar();
      this.cameras.main.setVisible(false);
      return;
    }
    const dt = Math.min(dtMs, 100) / 1000;
    if (this.montado && (st.fase || 1) !== this.faseMontada) this.desmontar();
    if (!this.montado) this.montar();
    this.cameras.main.setVisible(true);
    if (corrigirCamera(this)) this.ajustarZoom();
    this.sincronizarRemovidos();
    // relógio da fase: anda sozinho e se ajusta devagar ao do servidor
    const srv = Number(st.relogio) || 0;
    if (Math.abs(srv - this.relogio) > 0.5) this.relogio = srv;
    // congelada de impacto: por um instante o meu herói, os monstros e os tiros param no lugar
    if (this.time.now < this.paradaAte) {
      this.inimigos.forEach(v => v.corpo.anims.pause());
      this.desenharHerois(0);
      this.camera(dt);
      return;
    }
    this.inimigos.forEach(v => { if (v.corpo.anims.isPaused && !v.corpo.getData('gelo')) v.corpo.anims.resume(); });
    // física em passos fixos: o pulo fica igual em celular lento e em PC rápido
    for (let resto = dt; resto > 1e-6; resto -= 1 / 60) {
      const passo = Math.min(resto, 1 / 60);
      this.agora += passo;
      this.relogio += passo;
      if (this.modo === 'jogador') this.fisica(passo);
    }
    this.relogio += (srv - this.relogio) * 0.05;
    this.desenharInimigos(dt);
    this.desenharHerois(dt);
    this.desenharTiros(dt);
    this.desenharAltares();
    this.atualizarSerras();
    this.atualizarObjetos();
    this.desenharMiraToque();
    this.camera(dt);
  }
}
