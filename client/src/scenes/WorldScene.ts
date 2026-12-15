import Phaser from 'phaser';
import type { Room } from 'colyseus.js';
import { CLASSES, COR_RARIDADE, PODERES, RAIO_JOGADOR, TEMAS, TEMA_ARENA, alcanceMira, defObstaculo, mulberry32, pick, type ClassId, type FxMsg, type PowerDef } from '@rpg/shared';
import { ATLAS, alturaQuadro, animDe, carregarSprites, criarAnimacoes } from './sprites';
import { COR_PEDACOS, OBST_BASE_Y, OBST_H, OBST_RAIO, gerarTexturas, texturaChao, texturaDecoracao, texturaObstaculo } from './texturas';
import { banner } from '../ui/dom';
import { efeitoArea, enfeiteArea, intervaloArea, visualProjetil } from './efeitosPoder';
import { corrigirCamera } from '../ui/telaEstavel';

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const TXT_FONT = '"Trebuchet MS","Segoe UI",sans-serif';
/** altura dos heróis na tela (px do mundo) */
const ALTURA_HEROI = 74;

interface Vis { c: Phaser.GameObjects.Container; x: number; y: number; visto: boolean }
interface PlayerVis extends Vis {
  corpo: Phaser.GameObjects.Sprite; pe: Phaser.GameObjects.Ellipse; anel: Phaser.GameObjects.Arc;
  nome: Phaser.GameObjects.Text; vida: Phaser.GameObjects.Graphics; extra: Phaser.GameObjects.Text;
  clones: Phaser.GameObjects.Sprite[]; classe: string; efeitos: string; cor: string;
  escala: number; ultimaVida: number; fantasma: boolean; esquerda: boolean;
}
interface MonsterVis extends Vis {
  corpo: Phaser.GameObjects.Sprite; vida: Phaser.GameObjects.Graphics; extra: Phaser.GameObjects.Text;
  efeitos: string; tint: number; ultimaVida: number; esquerda: boolean; aura?: Phaser.GameObjects.Ellipse;
}
interface ProjVis extends Vis { vx: number; vy: number; cor: number; rastro: boolean; giro: Phaser.GameObjects.Image | null }
interface ObstVis { c: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image; barra: Phaser.GameObjects.Graphics; alto: boolean; vida: number; r: number; x: number; y: number }

export type Modo = 'jogador' | 'telao';

/** Mira sendo feita pelo jogador: slot -1 = ataque básico. `manual` false = mira automática. */
export interface MiraVis { slot: -1 | 0 | 1 | 2; dx: number; dy: number; dist: number; manual: boolean }

const emoji = (scene: Phaser.Scene, x: number, y: number, txt: string, tamanho: number) =>
  scene.add.text(x, y, txt, { fontFamily: EMOJI_FONT, fontSize: `${tamanho}px` }).setOrigin(0.5);

const corNum = (hex: string) => Phaser.Display.Color.HexStringToColor(hex).color;
const spriteClasse = (c: string) => CLASSES[c as ClassId]?.sprite ?? 'wizzard_m';

export class WorldScene extends Phaser.Scene {
  room!: Room;
  meuId = '';
  modo: Modo = 'jogador';
  input2 = { x: 0, y: 0 };
  private chave = '';
  private chao?: Phaser.GameObjects.TileSprite;
  private decor: Phaser.GameObjects.GameObject[] = [];
  private obst = new Map<string, ObstVis>();
  private players = new Map<string, PlayerVis>();
  private monsters = new Map<string, MonsterVis>();
  private projs = new Map<string, ProjVis>();
  private loots = new Map<string, Vis>();
  private chests = new Map<string, Vis>();
  private orbes = new Map<string, Vis>();
  private areas = new Map<string, Vis & { proxEfeito: number; anel: Phaser.GameObjects.Graphics }>();
  private zona!: Phaser.GameObjects.Graphics;
  private zonaDesenhada = '';
  private alvoCamera!: Phaser.GameObjects.Zone;
  private predito = { x: 0, y: 0, ok: false };
  private rastro!: Phaser.GameObjects.Particles.ParticleEmitter;
  private proxRastro = 0;
  private setaChefe!: Phaser.GameObjects.Container;
  private miraG!: Phaser.GameObjects.Graphics;
  mira: MiraVis | null = null;

  constructor() { super('mundo'); }

  iniciar(room: Room, meuId: string, modo: Modo) {
    this.room = room;
    this.meuId = meuId;
    this.modo = modo;
    room.onMessage('fx', (lista: FxMsg[]) => { if (room.state.etapa !== 'castelo') lista.forEach(f => this.efeito(f)); });
  }

  preload() {
    carregarSprites(this);
  }

  create() {
    criarAnimacoes(this);
    gerarTexturas(this);
    this.zona = this.add.graphics().setDepth(900);
    this.alvoCamera = this.add.zone(0, 0, 1, 1);
    this.cameras.main.setBackgroundColor('#2b1d4e');
    this.scale.on('resize', () => { corrigirCamera(this); this.ajustarZoom(); });
    this.rastro = this.add.particles(0, 0, 'faisca', {
      lifespan: 260, scale: { start: 0.55, end: 0 }, alpha: { start: 0.8, end: 0 }, emitting: false, blendMode: 'ADD',
    }).setDepth(4990);
    const seta = this.add.triangle(0, 0, 0, -12, 26, 0, 0, 12, 0xff3355).setStrokeStyle(3, 0xffffff);
    const coroa = this.add.text(-22, 0, '👑', { fontFamily: EMOJI_FONT, fontSize: '20px' }).setOrigin(0.5);
    this.setaChefe = this.add.container(0, 0, [seta, coroa]).setDepth(9500).setVisible(false);
    this.miraG = this.add.graphics().setDepth(4500);
  }

  /** Posição (no mundo) do meu herói como aparece na tela. */
  minhaPos(): { x: number; y: number } | null {
    const v = this.players.get(this.meuId);
    return v ? { x: v.x, y: v.y } : null;
  }

  /** Converte coordenadas da tela (clientX/Y) para o mundo. */
  telaParaMundo(cx: number, cy: number): { x: number; y: number } {
    const r = this.game.canvas.getBoundingClientRect();
    const p = this.cameras.main.getWorldPoint(cx - r.left, cy - r.top);
    return { x: p.x, y: p.y };
  }

  /** Inimigo mais próximo dentro do alcance (igual à mira automática do servidor). */
  alvoAuto(alcance: number): { x: number; y: number } | null {
    const eu = this.minhaPos();
    if (!eu) return null;
    const st = this.room.state;
    let melhor: { x: number; y: number } | null = null, dMelhor = alcance + 60;
    const testar = (x: number, y: number, raio: number) => {
      const d = Math.hypot(x - eu.x, y - eu.y) - raio;
      if (d < dMelhor) { dMelhor = d; melhor = { x, y }; }
    };
    for (const [id, v] of this.monsters) { const m = st.monsters.get(id); if (m) testar(v.x, v.y, m.raio); }
    if (st.etapa === 'arena') {
      st.players.forEach((p: any, id: string) => {
        if (id !== this.meuId && p.vivo && !p.efeitos.includes('invis')) { const v = this.players.get(id); if (v) testar(v.x, v.y, RAIO_JOGADOR); }
      });
    }
    return melhor;
  }

  /** Desenha no chão para onde o ataque/poder vai. */
  private desenharMira() {
    const g = this.miraG;
    g.clear();
    const st = this.room.state;
    const me = st.players.get(this.meuId);
    const eu = this.minhaPos();
    if (!this.mira || !me || !eu || !me.vivo || this.modo !== 'jogador') return;
    const m = this.mira;
    const def: PowerDef | undefined = m.slot === -1 ? CLASSES[me.classe as ClassId]?.basico : PODERES[[me.pw0, me.pw1, me.pw2][m.slot]];
    if (!def) return;
    const alc = def.kind === 'projetil' ? def.alcance ?? 400 : alcanceMira(def);
    let dx = m.dx, dy = m.dy, frac = m.dist;
    let alvo: { x: number; y: number } | null = null;
    if (!m.manual) {
      alvo = this.alvoAuto(def.kind === 'area' ? (def.distancia ?? 0) + (def.raio ?? 100) : alc);
      const ax = alvo ? alvo.x - eu.x : me.dirX || 1, ay = alvo ? alvo.y - eu.y : me.dirY;
      const l = Math.hypot(ax, ay) || 1;
      dx = ax / l; dy = ay / l; frac = 1;
    }
    const cor = def.cor;
    const pulso = 0.25 + 0.1 * Math.sin(this.time.now / 120);
    switch (def.kind) {
      case 'projetil': {
        const qtd = def.qtd ?? 1, leque = def.leque ?? 0;
        const base = Math.atan2(dy, dx);
        for (let i = 0; i < qtd; i++) {
          const a = qtd === 1 ? base : base - leque / 2 + (leque * i) / (qtd - 1);
          const fx = eu.x + Math.cos(a) * alc, fy = eu.y + Math.sin(a) * alc;
          g.lineStyle(Math.max(8, (def.raio ?? 8) * 2), cor, pulso).lineBetween(eu.x, eu.y, fx, fy);
          g.lineStyle(2, 0xffffff, 0.7).lineBetween(eu.x, eu.y, fx, fy);
          g.fillStyle(0xffffff, 0.8).fillCircle(fx, fy, 5);
        }
        break;
      }
      case 'area': {
        const raio = def.raio ?? 100;
        let cx = eu.x, cy = eu.y;
        if ((def.distancia ?? 0) > 0) {
          if (alvo && !m.manual) { cx = alvo.x; cy = alvo.y; } else if (!m.manual) { cx += dx * (def.distancia ?? 0); cy += dy * (def.distancia ?? 0); }
          else { cx += dx * alc * frac; cy += dy * alc * frac; }
          g.lineStyle(2, 0xffffff, 0.5).lineBetween(eu.x, eu.y, cx, cy);
          g.lineStyle(2, cor, 0.35).strokeCircle(eu.x, eu.y, alc);
        }
        g.fillStyle(cor, pulso).fillCircle(cx, cy, raio);
        g.lineStyle(4, cor, 0.9).strokeCircle(cx, cy, raio);
        break;
      }
      case 'dash': {
        const d = def.teleporte && m.manual ? Math.max(50, alc * frac) : alc;
        const fx = eu.x + dx * d, fy = eu.y + dy * d;
        g.lineStyle(RAIO_JOGADOR * 2, cor, pulso).lineBetween(eu.x, eu.y, fx, fy);
        g.lineStyle(3, cor, 0.9).strokeCircle(fx, fy, RAIO_JOGADOR + 4);
        break;
      }
      case 'muralha': {
        const cx = eu.x + dx * 95, cy = eu.y + dy * 95;
        const px = -dy * 110, py = dx * 110;
        g.lineStyle(26, cor, pulso + 0.15).lineBetween(cx - px, cy - py, cx + px, cy + py);
        break;
      }
      default:
        g.fillStyle(cor, pulso * 0.7).fillCircle(eu.x, eu.y, def.raio ?? 60);
        g.lineStyle(3, cor, 0.9).strokeCircle(eu.x, eu.y, def.raio ?? 60);
    }
  }

  /** Seta em volta do meu herói apontando para o chefão quando ele está fora da tela. */
  private apontarChefe() {
    const st = this.room.state;
    const eu = this.players.get(this.meuId);
    const chefe = st.chefe ? this.monsters.get(st.chefe) : undefined;
    const fora = !!chefe && !!eu && this.modo === 'jogador' && !this.cameras.main.worldView.contains(chefe.x, chefe.y);
    this.setaChefe.setVisible(fora);
    if (!fora) return;
    const ang = Math.atan2(chefe!.y - eu!.y, chefe!.x - eu!.x);
    const pulso = 92 + Math.sin(this.time.now / 150) * 6;
    this.setaChefe.setPosition(eu!.x + Math.cos(ang) * pulso, eu!.y - 20 + Math.sin(ang) * pulso);
    (this.setaChefe.list[0] as Phaser.GameObjects.Triangle).setRotation(ang);
    (this.setaChefe.list[1] as Phaser.GameObjects.Text).setPosition(-Math.cos(ang) * 22, -Math.sin(ang) * 22);
  }

  private ajustarZoom() {
    const cam = this.cameras.main;
    const w = this.scale.width, h = this.scale.height;
    const st = this.room?.state;
    if (this.modo === 'telao' && st) {
      const lateral = w > 900 ? 330 : 0;
      const z = Math.min((w - lateral - 20) / st.mapaW, (h - 20) / st.mapaH);
      cam.setZoom(z);
      cam.removeBounds();
      cam.centerOn(st.mapaW / 2 + lateral / 2 / z, st.mapaH / 2);
    } else {
      cam.setZoom(Phaser.Math.Clamp(Math.min(w / 1000, h / 600), 0.55, 1.25));
    }
  }

  // ------------------------------------------------------------------ mapa
  private montarMapa() {
    const st = this.room.state;
    const chave = `${st.mapaSeed}:${st.tema}:${st.mapaW}`;
    if (chave === this.chave) return;
    this.chave = chave;
    this.decor.forEach(d => d.destroy());
    this.decor = [];
    this.chao?.destroy();

    const arena = st.tema >= TEMAS.length;
    const tema = arena ? TEMA_ARENA : TEMAS[st.tema];
    const texKey = `chao${st.tema}`;
    texturaChao(this, texKey, tema.chao, tema.chao2, arena || st.tema === 1);
    this.chao = this.add.tileSprite(0, 0, st.mapaW, st.mapaH, texKey).setOrigin(0).setDepth(-10);
    const borda = this.add.graphics().setDepth(-9);
    borda.lineStyle(14, 0x1a1033, 0.85).strokeRect(0, 0, st.mapaW, st.mapaH);
    this.decor.push(borda);
    const rng = mulberry32(st.mapaSeed + 99);
    for (let i = 0; i < (st.mapaW * st.mapaH) / 22000; i++) {
      const nome = pick(rng, tema.decoracao);
      const d = this.add.image(rng() * st.mapaW, rng() * st.mapaH, texturaDecoracao(nome))
        .setScale(0.8 + rng() * 0.6).setAlpha(0.8).setDepth(-8);
      if (nome === 'flor') d.setTint(pick(rng, [0xffffff, 0xff8fb1, 0xffe066, 0xb39ddb, 0x80d8ff]));
      if (rng() < 0.5) d.setFlipX(true);
      this.decor.push(d);
    }
    if (this.modo === 'jogador') {
      this.cameras.main.setBounds(-200, -200, st.mapaW + 400, st.mapaH + 400);
      this.cameras.main.startFollow(this.alvoCamera, true, 0.15, 0.15);
    }
    this.ajustarZoom();
  }

  private sincronizarObstaculos() {
    const vistos = new Set<string>();
    const eu = this.players.get(this.meuId);
    this.room.state.obstaculos.forEach((o: any) => {
      vistos.add(o.id);
      let v = this.obst.get(o.id);
      if (!v) {
        const def = defObstaculo(o.tipo);
        const escala = o.r / OBST_RAIO;
        const sombra = this.add.ellipse(0, o.r * 0.2, o.r * 2.3, o.r * 0.9, 0x000000, 0.22);
        const img = this.add.image(0, 0, texturaObstaculo(o.tipo, o.id)).setOrigin(0.5, OBST_BASE_Y / OBST_H).setScale(escala);
        if ((Number(o.id.replace(/\D/g, '')) || 0) % 3 === 0) img.setFlipX(true);
        const barra = this.add.graphics();
        const c = this.add.container(o.x, o.y, [sombra, img, barra]).setDepth(o.y);
        if (o.temp) {
          c.setScale(0.2);
          this.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.out' });
        }
        v = { c, img, barra, alto: !!def?.alto, vida: o.vida, r: o.r, x: o.x, y: o.y };
        this.obst.set(o.id, v);
      }
      if (v.vida !== o.vida) {
        v.vida = o.vida;
        v.barra.clear();
        if (o.vidaMax > 0 && o.vida < o.vidaMax) {
          const larg = o.r * 1.6, y = -o.r * 2.2;
          v.barra.fillStyle(0x000000, 0.55).fillRoundedRect(-larg / 2 - 2, y - 2, larg + 4, 8, 3);
          v.barra.fillStyle(0xffc21a).fillRoundedRect(-larg / 2, y, larg * (o.vida / o.vidaMax), 4, 2);
          v.img.setTint(o.vida < o.vidaMax * 0.4 ? 0xffb0a0 : 0xffe0d0);
        }
      }
      // objetos altos ficam transparentes quando o meu herói passa atrás
      if (v.alto && eu) {
        const atras = eu.y < v.y && v.y - eu.y < v.r * 3.2 && Math.abs(eu.x - v.x) < v.r * 1.5;
        const alvo = atras ? 0.45 : 1;
        if (v.img.alpha !== alvo) v.img.setAlpha(Math.abs(v.img.alpha - alvo) < 0.03 ? alvo : Phaser.Math.Linear(v.img.alpha, alvo, 0.25));
      }
    });
    for (const [id, v] of this.obst) if (!vistos.has(id)) { v.c.destroy(); this.obst.delete(id); }
  }

  // ------------------------------------------------------------------ entidades
  private criarJogador(p: any): PlayerVis {
    const sprite = spriteClasse(p.classe);
    const escala = ALTURA_HEROI / alturaQuadro(this, sprite);
    const sombra = this.add.ellipse(0, 20, 40, 12, 0x000000, 0.3);
    const pe = this.add.ellipse(0, 20, 50, 18).setStrokeStyle(3, corNum(p.cor), 0.95).setFillStyle(corNum(p.cor), 0.3);
    const anel = this.add.circle(0, -8, RAIO_JOGADOR + 14).setStrokeStyle(4, 0x64b5f6).setVisible(false);
    const corpo = this.add.sprite(0, 22, ATLAS).setOrigin(0.5, 1).setScale(escala);
    corpo.play(animDe(this, sprite, false));
    const nome = this.add.text(0, -ALTURA_HEROI + 4, p.nome, { fontFamily: TXT_FONT, fontSize: '15px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 4 }).setOrigin(0.5);
    const vida = this.add.graphics();
    const extra = emoji(this, 22, -50, '', 18);
    const clones = [0, 1, 2].map(() => this.add.sprite(0, 22, ATLAS).setOrigin(0.5, 1).setScale(escala).setAlpha(0.4).setTintFill(0x3d2a6b).setVisible(false));
    clones.forEach(cl => cl.play(animDe(this, sprite, true)));
    const c = this.add.container(p.x, p.y, [sombra, pe, ...clones, anel, corpo, extra, vida, nome]);
    if (p.id === this.meuId) {
      const seta = this.add.triangle(0, -ALTURA_HEROI - 16, 0, 0, 14, 0, 7, 10, 0xffc21a);
      c.add(seta);
      this.tweens.add({ targets: seta, y: -ALTURA_HEROI - 10, yoyo: true, repeat: -1, duration: 500 });
    }
    return {
      c, x: p.x, y: p.y, visto: true, corpo, pe, anel, nome, vida, extra, clones, classe: p.classe, efeitos: '', cor: p.cor,
      escala, ultimaVida: p.vida, fantasma: false, esquerda: false,
    };
  }

  private desenharVida(g: Phaser.GameObjects.Graphics, y: number, larg: number, pct: number, cor = 0x39d98a, alt = 6) {
    g.clear();
    g.fillStyle(0x000000, 0.6).fillRoundedRect(-larg / 2 - 2, y - 2, larg + 4, alt + 4, 4);
    g.fillStyle(pct > 0.3 ? cor : 0xff5a6e).fillRoundedRect(-larg / 2, y, Math.max(0, larg * pct), alt, 3);
  }

  /** Pisca avermelhado ao levar dano (no máximo ~4x por segundo, para não ficar piscando sem parar). */
  private piscar(s: Phaser.GameObjects.Sprite, tint: number) {
    const agora = this.time.now;
    if (agora < (s.getData('piscouAte') ?? 0)) return;
    s.setData('piscouAte', agora + 240);
    s.setTint(0xff6f6f);
    this.time.delayedCall(90, () => { if (s.active) { if (tint === 0xffffff) s.clearTint(); else s.setTint(tint); } });
  }

  private sincronizarJogadores(dt: number) {
    const st = this.room.state;
    for (const v of this.players.values()) v.visto = false;
    st.players.forEach((p: any, id: string) => {
      let v = this.players.get(id);
      if (!v) { v = this.criarJogador(p); this.players.set(id, v); }
      v.visto = true;
      const sprite = spriteClasse(p.classe);
      if (v.classe !== p.classe || v.cor !== p.cor) {
        v.classe = p.classe; v.cor = p.cor;
        v.escala = ALTURA_HEROI / alturaQuadro(this, sprite);
        v.corpo.setScale(v.escala);
        v.clones.forEach(cl => { cl.setScale(v!.escala); cl.play(animDe(this, sprite, true)); });
        v.pe.setStrokeStyle(3, corNum(p.cor), 0.95).setFillStyle(corNum(p.cor), 0.3);
      }
      if (v.nome.text !== p.nome) v.nome.setText(p.nome);

      // posição: predição para mim, interpolação para os outros
      const eu = id === this.meuId && this.modo === 'jogador';
      const ef: string = p.efeitos;
      const antesX = v.x, antesY = v.y;
      if (eu && p.vivo && !p.fantasma && !/congelado|preso|protegido/.test(ef) && st.etapa !== 'lobby') {
        if (!this.predito.ok) this.predito = { x: p.x, y: p.y, ok: true };
        const vel = p.vel * (ef.includes('lento') ? 0.5 : 1);
        this.predito.x += this.input2.x * vel * dt;
        this.predito.y += this.input2.y * vel * dt;
        const erro = Math.hypot(p.x - this.predito.x, p.y - this.predito.y);
        if (erro > 140) { this.predito.x = p.x; this.predito.y = p.y; }
        else { this.predito.x += (p.x - this.predito.x) * 0.12; this.predito.y += (p.y - this.predito.y) * 0.12; }
        v.x = this.predito.x; v.y = this.predito.y;
      } else {
        if (eu) this.predito.ok = false;
        const k = Math.min(1, dt * 14);
        const salto = Math.hypot(p.x - v.x, p.y - v.y) > 300;
        v.x = salto ? p.x : v.x + (p.x - v.x) * k;
        v.y = salto ? p.y : v.y + (p.y - v.y) * k;
      }
      v.c.setPosition(v.x, v.y).setDepth(v.y + 1);
      if (eu) this.alvoCamera.setPosition(v.x, v.y);

      // animação: correndo/parado e para onde olha
      const desloc = dt > 0 ? Math.hypot(v.x - antesX, v.y - antesY) / dt : 0;
      const dirX = eu ? this.input2.x : v.x - antesX;
      if (dirX < -0.05) v.esquerda = true; else if (dirX > 0.05) v.esquerda = false;
      v.corpo.setFlipX(v.esquerda);
      const anim = animDe(this, sprite, desloc > 25 && !p.fantasma);
      if (v.corpo.anims.currentAnim?.key !== anim) v.corpo.play(anim);

      // aparência
      const visivel = p.vivo || p.fantasma;
      v.c.setVisible(visivel && st.etapa !== 'lobby');
      if (p.fantasma) {
        if (!v.fantasma) { v.fantasma = true; v.corpo.setTintFill(0xe8f4ff); v.pe.setVisible(false); v.vida.clear(); }
        v.c.setAlpha(0.5);
        v.corpo.setY(22 + Math.sin(this.time.now / 300) * 6);
      } else {
        if (v.fantasma) { v.fantasma = false; v.corpo.clearTint(); v.pe.setVisible(true); v.corpo.setY(22); v.efeitos = '#'; }
        let alpha = 1;
        if (ef.includes('invis')) alpha = eu ? 0.35 : 0.08;
        if (ef.includes('invul')) alpha *= 0.6 + 0.4 * Math.sin(this.time.now / 60);
        if (!p.conectado) alpha *= 0.4;
        v.c.setAlpha(alpha);
        v.c.setScale(ef.includes('urso') ? 1.35 : 1);
        this.desenharVida(v.vida, -ALTURA_HEROI + 14, 48, p.vida / Math.max(1, p.vidaMax));
        if (p.vida < v.ultimaVida - 0.5) this.piscar(v.corpo, this.tintJogador(ef));
      }
      v.ultimaVida = p.vida;
      if (v.efeitos !== ef && !p.fantasma) {
        v.efeitos = ef;
        v.anel.setVisible(ef.includes('escudo') || ef.includes('preso'));
        v.anel.setStrokeStyle(4, ef.includes('preso') ? 0x2e7d32 : 0x64b5f6);
        const extra = ef.includes('protegido') ? '❓' : ef.includes('congelado') ? '🧊' : ef.includes('preso') ? '🌿' : ef.includes('lento') ? '🐌' : '';
        v.extra.setText(!p.conectado ? '📵' : extra);
        const tint = this.tintJogador(ef);
        if (tint === 0xffffff) v.corpo.clearTint(); else v.corpo.setTint(tint);
      }
      const comClones = ef.includes('clones') && !p.fantasma;
      v.clones.forEach((cl, i) => {
        cl.setVisible(comClones);
        if (comClones) {
          const a = this.time.now / 300 + (i / 3) * Math.PI * 2;
          cl.setPosition(Math.cos(a) * 40, 22 + Math.sin(a) * 26).setFlipX(v!.esquerda);
        }
      });
    });
    for (const [id, v] of this.players) if (!v.visto) { v.c.destroy(); this.players.delete(id); }
  }

  private tintJogador(ef: string) {
    if (ef.includes('congelado')) return 0x9fdcff;
    if (ef.includes('urso')) return 0xc49a6c;
    if (ef.includes('lento')) return 0xc8d8ff;
    return 0xffffff;
  }

  private criarMonstro(m: any): MonsterVis {
    const altura = m.raio * (m.chefe ? 2.6 : 2.3);
    const escala = altura / alturaQuadro(this, m.sprite);
    const base = m.raio * 0.85;
    const sombra = this.add.ellipse(0, base, m.raio * 1.9, m.raio * 0.6, 0x000000, 0.3);
    const corpo = this.add.sprite(0, base + 2, ATLAS).setOrigin(0.5, 1).setScale(escala);
    corpo.play(animDe(this, m.sprite, false));
    if (m.tint !== 0xffffff) corpo.setTint(m.tint);
    const vida = this.add.graphics();
    const extra = emoji(this, m.raio * 0.8, -m.raio * 1.4, '', 16);
    const filhos: Phaser.GameObjects.GameObject[] = [sombra, corpo, vida, extra];
    let aura: Phaser.GameObjects.Ellipse | undefined;
    if (m.chefe) {
      aura = this.add.ellipse(0, base, m.raio * 3, m.raio * 1.1, 0xff3355, 0.25).setStrokeStyle(4, 0xffc21a, 0.8);
      filhos.splice(1, 0, aura);
      this.tweens.add({ targets: aura, scaleX: 1.15, scaleY: 1.15, alpha: 0.5, yoyo: true, repeat: -1, duration: 600 });
      const nome = this.add.text(0, -altura - 4, this.room.state.chefeNome || 'Chefão', {
        fontFamily: TXT_FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffe066', stroke: '#2b1d4e', strokeThickness: 5,
      }).setOrigin(0.5);
      filhos.push(nome);
    }
    const c = this.add.container(m.x, m.y, filhos).setScale(0.1);
    this.tweens.add({ targets: c, scale: 1, duration: m.chefe ? 700 : 250, ease: 'Back.out' });
    return { c, x: m.x, y: m.y, visto: true, corpo, vida, extra, efeitos: '', tint: m.tint, ultimaVida: m.vida, esquerda: false, aura };
  }

  private sincronizarMonstros(dt: number) {
    for (const v of this.monsters.values()) v.visto = false;
    this.room.state.monsters.forEach((m: any, id: string) => {
      let v = this.monsters.get(id);
      if (!v) { v = this.criarMonstro(m); this.monsters.set(id, v); }
      v.visto = true;
      const k = Math.min(1, dt * 12);
      const dx = m.x - v.x, dy = m.y - v.y;
      v.x += dx * k; v.y += dy * k;
      if (dx < -0.5) v.esquerda = true; else if (dx > 0.5) v.esquerda = false;
      v.corpo.setFlipX(v.esquerda);
      const anim = animDe(this, m.sprite, Math.hypot(dx, dy) > 1.5);
      if (v.corpo.anims.currentAnim?.key !== anim) v.corpo.play(anim);
      v.c.setPosition(v.x, v.y).setDepth(v.y);
      const altura = m.raio * (m.chefe ? 2.6 : 2.3);
      if (m.vida < m.vidaMax) {
        if (m.chefe) this.desenharVida(v.vida, -altura - 30, m.raio * 2.4, m.vida / m.vidaMax, 0xff3355, 10);
        else this.desenharVida(v.vida, -altura - 8, m.raio * 1.6, m.vida / m.vidaMax, 0xffa726);
      }
      if (m.vida < v.ultimaVida - 0.5) this.piscar(v.corpo, m.efeitos.includes('congelado') ? 0x99ddff : v.tint);
      v.ultimaVida = m.vida;
      if (v.efeitos !== m.efeitos) {
        v.efeitos = m.efeitos;
        v.extra.setText(m.efeitos.includes('congelado') ? '🧊' : m.efeitos.includes('preso') ? '🌿' : m.efeitos.includes('lento') ? '🐌' : '');
        const tint = m.efeitos.includes('congelado') ? 0x99ddff : v.tint;
        if (tint === 0xffffff) v.corpo.clearTint(); else v.corpo.setTint(tint);
        if (m.efeitos.includes('congelado')) v.corpo.anims.pause(); else v.corpo.anims.resume();
      }
    });
    for (const [id, v] of this.monsters) if (!v.visto) { v.c.destroy(); this.monsters.delete(id); }
  }

  private criarProjetil(p: any): ProjVis {
    let filhos: Phaser.GameObjects.GameObject[];
    let giro: Phaser.GameObjects.Image | null = null;
    let rastro = true, cor = p.cor;
    if (p.raio >= 25) {
      // golpe corpo a corpo: um "corte" em arco
      filhos = [this.add.image(0, 0, 'corte').setRotation(Math.atan2(p.vy, p.vx)).setScale(p.raio / 26).setTint(p.cor).setAlpha(0.85)];
      rastro = false;
    } else {
      const vis = visualProjetil(this, p);
      filhos = vis.filhos; giro = vis.giro as Phaser.GameObjects.Image | null; rastro = vis.rastro; cor = vis.corRastro;
    }
    const c = this.add.container(p.x, p.y, filhos).setDepth(5000);
    return { c, x: p.x, y: p.y, visto: true, vx: p.vx, vy: p.vy, cor, rastro, giro };
  }

  private sincronizarProjeteis(dt: number) {
    for (const v of this.projs.values()) v.visto = false;
    const emitir = this.time.now >= this.proxRastro;
    if (emitir) this.proxRastro = this.time.now + 40;
    this.room.state.projs.forEach((p: any, id: string) => {
      let v = this.projs.get(id);
      if (!v) { v = this.criarProjetil(p); this.projs.set(id, v); }
      v.visto = true;
      v.x += v.vx * dt; v.y += v.vy * dt;
      v.x += (p.x - v.x) * 0.3; v.y += (p.y - v.y) * 0.3;
      v.c.setPosition(v.x, v.y);
      if (v.giro) v.giro.rotation += dt * 14;
      if (v.rastro && emitir) { this.rastro.setParticleTint(v.cor); this.rastro.emitParticleAt(v.x, v.y, 1); }
    });
    for (const [id, v] of this.projs) if (!v.visto) { v.c.destroy(); this.projs.delete(id); }
  }

  private sincronizarSimples(mapa: Map<string, Vis>, fonte: any, criar: (o: any) => Phaser.GameObjects.Container) {
    for (const v of mapa.values()) v.visto = false;
    fonte.forEach((o: any, id: string) => {
      let v = mapa.get(id);
      if (!v) { const c = criar(o); v = { c, x: o.x, y: o.y, visto: true }; mapa.set(id, v); }
      v.visto = true;
    });
    for (const [id, v] of mapa) if (!v.visto) { v.c.destroy(); mapa.delete(id); }
  }

  private criarLoot(l: any) {
    if (l.raridade === 'poder') return this.criarTomo(l);
    const cor = corNum(COR_RARIDADE[l.raridade as keyof typeof COR_RARIDADE] ?? '#ffffff');
    const raio = this.add.image(0, 0, 'faisca').setScale(2.2).setTint(cor).setAlpha(0.7).setBlendMode(Phaser.BlendModes.ADD);
    const brilho = this.add.circle(0, 0, 20, 0x1a1033, 0.55).setStrokeStyle(3, cor);
    const ic = emoji(this, 0, 0, l.icone, 24);
    const c = this.add.container(l.x, l.y, [raio, brilho, ic]).setDepth(l.y - 1);
    this.tweens.add({ targets: [ic, brilho], y: -6, yoyo: true, repeat: -1, duration: 600, ease: 'Sine.inOut' });
    this.tweens.add({ targets: raio, scale: 2.8, alpha: 0.35, yoyo: true, repeat: -1, duration: 700 });
    return c;
  }

  /** Tomo de Poder: livro mágico flutuando com o ícone do poder. */
  private criarTomo(l: any) {
    const luz = this.add.image(0, 0, 'faisca').setScale(3).setTint(0xd16bff).setAlpha(0.8).setBlendMode(Phaser.BlendModes.ADD);
    const disco = this.add.circle(0, 0, 22, 0x2b1d4e, 0.85).setStrokeStyle(3, 0xe0a8ff);
    const livro = emoji(this, 0, 0, '📖', 26);
    const ic = emoji(this, 16, -18, l.icone, 18);
    const c = this.add.container(l.x, l.y, [luz, disco, livro, ic]).setDepth(l.y - 1);
    this.tweens.add({ targets: [disco, livro, ic], y: '-=7', yoyo: true, repeat: -1, duration: 700, ease: 'Sine.inOut' });
    this.tweens.add({ targets: luz, scale: 3.8, alpha: 0.4, yoyo: true, repeat: -1, duration: 600 });
    return c;
  }

  private criarBau(b: any) {
    const luz = this.add.image(0, 0, 'faisca').setScale(3.4).setTint(0xffc21a).setAlpha(0.55).setBlendMode(Phaser.BlendModes.ADD);
    const sombra = this.add.ellipse(0, 22, 50, 14, 0x000000, 0.3);
    const bau = this.add.image(0, 22, ATLAS, 'chest_full_open_anim_f0').setOrigin(0.5, 1).setScale(3.2);
    const brilhos = [0, 1, 2].map(i => this.add.image(-18 + i * 18, -20, 'estrela').setScale(0.35).setTint(0xfff3b0).setAlpha(0));
    const c = this.add.container(b.x, b.y, [luz, sombra, bau, ...brilhos]).setDepth(b.y).setScale(0.1);
    this.tweens.add({ targets: c, scale: 1, duration: 400, ease: 'Back.out' });
    this.tweens.add({ targets: luz, scale: 4.2, alpha: 0.25, yoyo: true, repeat: -1, duration: 900 });
    this.tweens.add({ targets: bau, y: 16, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.inOut' });
    brilhos.forEach((s, i) => this.tweens.add({ targets: s, alpha: 1, angle: 90, scale: 0.55, yoyo: true, repeat: -1, duration: 500, delay: i * 350, repeatDelay: 600 }));
    return c;
  }

  private criarOrbe(o: any) {
    const halo = this.add.image(0, 0, 'faisca').setScale(3).setTint(0xffc21a).setBlendMode(Phaser.BlendModes.ADD);
    const orbe = this.add.image(0, 0, 'orbe').setScale(0.9);
    const c = this.add.container(o.x, o.y, [halo, orbe]).setDepth(o.y).setScale(0.1);
    this.tweens.add({ targets: c, scale: 1, duration: 350, ease: 'Back.out' });
    this.tweens.add({ targets: orbe, y: -8, yoyo: true, repeat: -1, duration: 650, ease: 'Sine.inOut' });
    this.tweens.add({ targets: halo, scale: 3.8, alpha: 0.5, yoyo: true, repeat: -1, duration: 500 });
    return c;
  }

  private sincronizarAreas() {
    for (const v of this.areas.values()) v.visto = false;
    this.room.state.areas.forEach((a: any, id: string) => {
      let v = this.areas.get(id);
      if (!v) {
        const circ = this.add.circle(0, 0, a.raio, a.cor, 0.16).setStrokeStyle(3, a.cor, 0.7);
        const anel = this.add.graphics();
        anel.lineStyle(5, a.cor, 0.9);
        for (let i = 0; i < 8; i++) anel.beginPath().arc(0, 0, a.raio - 6, (i / 8) * Math.PI * 2, (i / 8) * Math.PI * 2 + 0.45).strokePath();
        const c = this.add.container(a.x, a.y, [circ, anel, ...enfeiteArea(this, a)]).setDepth(4000).setScale(0.3);
        this.tweens.add({ targets: c, scale: 1, duration: 200 });
        this.tweens.add({ targets: anel, angle: a.icone === '🌪️' ? 360 : -360, repeat: -1, duration: a.icone === '🌪️' ? 600 : 2400 });
        v = { c, x: a.x, y: a.y, visto: true, proxEfeito: 0, anel };
        this.areas.set(id, v);
      }
      v.visto = true;
      v.c.setPosition(a.x, a.y);
      if (this.time.now > v.proxEfeito) {
        v.proxEfeito = this.time.now + intervaloArea(a.icone);
        efeitoArea(this, a);
      }
    });
    for (const [id, v] of this.areas) if (!v.visto) {
      this.tweens.add({ targets: v.c, alpha: 0, duration: 200, onComplete: () => v.c.destroy() });
      this.areas.delete(id);
    }
  }

  private desenharZona() {
    const st = this.room.state;
    const chave = st.etapa === 'arena' ? `${st.zonaX}:${st.zonaY}:${st.zonaR}` : '';
    if (chave === this.zonaDesenhada) return;
    this.zonaDesenhada = chave;
    this.zona.clear();
    if (!chave) return;
    const espessura = 3000;
    this.zona.lineStyle(espessura, 0xff3355, 0.28).strokeCircle(st.zonaX, st.zonaY, st.zonaR + espessura / 2);
    this.zona.lineStyle(6, 0xffffff, 0.9).strokeCircle(st.zonaX, st.zonaY, st.zonaR);
  }

  // ------------------------------------------------------------------ efeitos
  private explodirParticulas(x: number, y: number, textura: string, cor: number, qtd: number, vel = 180, vida = 500, escala = 0.8) {
    const em = this.add.particles(x, y, textura, {
      speed: { min: vel * 0.3, max: vel }, lifespan: vida, scale: { start: escala, end: 0 }, alpha: { start: 1, end: 0 },
      rotate: { min: 0, max: 360 }, tint: cor, emitting: false, blendMode: textura === 'faisca' ? 'ADD' : 'NORMAL',
    }).setDepth(8000);
    em.explode(qtd);
    this.time.delayedCall(vida + 100, () => em.destroy());
  }

  private anel(x: number, y: number, r: number, cor: number, dur = 380, larg = 6) {
    const c = this.add.circle(x, y, r).setStrokeStyle(larg, cor, 0.9).setDepth(8000).setScale(0.2);
    this.tweens.add({ targets: c, scale: 1, alpha: 0, duration: dur, ease: 'Cubic.out', onComplete: () => c.destroy() });
  }

  efeito(f: FxMsg) {
    switch (f.t) {
      case 'dano': {
        const t = this.add.text(f.x + (Math.random() - 0.5) * 20, f.y, f.cura ? `+${f.v}` : `${f.v}`, {
          fontFamily: TXT_FONT, fontSize: f.cura ? '20px' : '22px', fontStyle: 'bold', color: f.cura ? '#7dffb0' : '#fff3a0', stroke: '#2b1d4e', strokeThickness: 5,
        }).setOrigin(0.5).setDepth(9000);
        this.tweens.add({ targets: t, y: f.y - 50, alpha: 0, scale: 1.3, duration: 800, ease: 'Cubic.out', onComplete: () => t.destroy() });
        break;
      }
      case 'explosao': {
        const flash = this.add.image(f.x, f.y, 'faisca').setScale(f.r / 10).setTint(f.cor).setBlendMode(Phaser.BlendModes.ADD).setDepth(8000);
        this.tweens.add({ targets: flash, alpha: 0, scale: f.r / 6, duration: 320, onComplete: () => flash.destroy() });
        this.anel(f.x, f.y, f.r, f.cor);
        this.explodirParticulas(f.x, f.y, 'faisca', f.cor, 18, f.r * 3);
        break;
      }
      case 'cura': {
        this.anel(f.x, f.y, f.r, 0x69f0ae, 600, 5);
        const em = this.add.particles(f.x, f.y, 'estrela', {
          x: { min: -f.r * 0.6, max: f.r * 0.6 }, y: { min: -f.r * 0.4, max: f.r * 0.4 }, speedY: { min: -90, max: -40 },
          lifespan: 700, scale: { start: 0.5, end: 0 }, tint: 0x69f0ae, emitting: false,
        }).setDepth(8001);
        em.explode(14);
        this.time.delayedCall(800, () => em.destroy());
        break;
      }
      case 'poder':
        this.anel(f.x, f.y + 40, 46, f.cor, 420, 5);
        this.explodirParticulas(f.x, f.y + 40, 'estrela', f.cor, 6, 120, 400, 0.4);
        break;
      case 'dash': {
        const passos = 6;
        for (let i = 0; i < passos; i++) {
          const x = f.x1 + ((f.x2 - f.x1) * i) / passos, y = f.y1 + ((f.y2 - f.y1) * i) / passos;
          const c = this.add.image(x, y, 'faisca').setScale(1.4).setTint(f.cor).setAlpha(0.6).setDepth(3000);
          this.tweens.add({ targets: c, alpha: 0, scale: 0.3, duration: 300 + i * 40, onComplete: () => c.destroy() });
        }
        break;
      }
      case 'teleporte': {
        this.explodirParticulas(f.x1, f.y1, 'faisca', f.cor, 16, 160, 380, 0.7);
        this.anel(f.x2, f.y2, 50, f.cor, 350, 5);
        this.explodirParticulas(f.x2, f.y2, 'estrela', f.cor, 10, 140, 450, 0.45);
        for (let i = 1; i < 6; i++) {
          const x = f.x1 + ((f.x2 - f.x1) * i) / 6, y = f.y1 + ((f.y2 - f.y1) * i) / 6;
          const s = this.add.image(x, y, 'estrela').setScale(0.3).setTint(f.cor).setDepth(3000);
          this.tweens.add({ targets: s, alpha: 0, angle: 180, duration: 260 + i * 50, onComplete: () => s.destroy() });
        }
        break;
      }
      case 'queda': {
        this.explodirParticulas(f.x, f.y, 'faisca', 0xdddddd, 10, 90, 500, 1.1);
        this.explodirParticulas(f.x, f.y, 'estrela', 0xffe066, 6, 120, 600, 0.45);
        break;
      }
      case 'levelup': {
        const t = this.add.text(f.x, f.y, f.texto, { fontFamily: TXT_FONT, fontSize: '17px', fontStyle: 'bold', color: '#ffe066', stroke: '#2b1d4e', strokeThickness: 5 }).setOrigin(0.5).setDepth(9000);
        this.tweens.add({ targets: t, y: f.y - 40, alpha: 0, duration: 1400, onComplete: () => t.destroy() });
        break;
      }
      case 'obst': {
        const v = this.obst.get(f.id);
        if (v) {
          this.tweens.killTweensOf(v.img);
          v.img.x = 0;
          this.tweens.add({ targets: v.img, x: { from: -5, to: 5 }, duration: 50, yoyo: true, repeat: 2, onComplete: () => { v.img.x = 0; } });
        }
        this.explodirParticulas(f.x, f.y, 'quadrado', 0xcccccc, 4, 100, 300, 0.6);
        break;
      }
      case 'quebra': {
        const cor = COR_PEDACOS[f.tipo] ?? 0x9e9e9e;
        this.explodirParticulas(f.x, f.y - 20, 'quadrado', cor, 16, 220, 650, 1.1);
        this.explodirParticulas(f.x, f.y - 20, 'faisca', 0xffffff, 6, 80, 400, 1.2);
        break;
      }
      case 'bau': {
        const s = this.add.sprite(f.x, f.y + 22, ATLAS, 'chest_full_open_anim_f0').setOrigin(0.5, 1).setScale(3.2).setDepth(f.y);
        s.play('chest_full_open');
        this.explodirParticulas(f.x, f.y - 10, 'estrela', 0xffe066, 12, 200, 700, 0.5);
        this.tweens.add({ targets: s, alpha: 0, delay: 600, duration: 400, onComplete: () => s.destroy() });
        break;
      }
      case 'moedas': {
        for (let i = 0; i < Math.min(6, 2 + f.v); i++) {
          const m = this.add.sprite(f.x, f.y, ATLAS, 'coin_anim_f0').setScale(3).setDepth(9000);
          m.play('coin');
          const dx = (Math.random() - 0.5) * 80;
          this.tweens.add({ targets: m, x: f.x + dx, y: f.y - 40 - Math.random() * 30, duration: 300, ease: 'Quad.out', yoyo: false,
            onComplete: () => this.tweens.add({ targets: m, y: m.y + 30, alpha: 0, duration: 400, onComplete: () => m.destroy() }) });
        }
        const t = this.add.text(f.x, f.y - 30, `+${f.v} 🪙`, { fontFamily: TXT_FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffe066', stroke: '#2b1d4e', strokeThickness: 5 }).setOrigin(0.5).setDepth(9001);
        this.tweens.add({ targets: t, y: f.y - 80, alpha: 0, duration: 1100, onComplete: () => t.destroy() });
        break;
      }
      case 'orbe':
        this.anel(f.x, f.y, 60, 0xffc21a, 400, 6);
        this.explodirParticulas(f.x, f.y, 'estrela', 0xffe066, 12, 220, 500, 0.5);
        break;
      case 'pancada': {
        this.anel(f.x, f.y + 20, f.r, f.cor, 450, 10);
        this.explodirParticulas(f.x, f.y + 30, 'quadrado', 0x8d6e63, 14, 260, 500, 0.9);
        const eu = this.players.get(this.meuId);
        if (eu && Math.hypot(eu.x - f.x, eu.y - f.y) < 600) this.cameras.main.shake(180, 0.006);
        break;
      }
      case 'banner':
        banner(f.texto, f.sub);
        break;
    }
  }

  update(_t: number, dtMs: number) {
    if (!this.room?.state?.players) return;
    const dt = Math.min(dtMs, 100) / 1000;
    const st = this.room.state;
    if (st.etapa === 'lobby' || st.etapa === 'castelo' || (st.etapa === 'podio' && st.modo === 'castelo')) { this.cameras.main.setVisible(false); return; }
    this.cameras.main.setVisible(true);
    if (corrigirCamera(this)) this.ajustarZoom();
    this.montarMapa();
    this.sincronizarJogadores(dt);
    this.sincronizarObstaculos();
    this.sincronizarMonstros(dt);
    this.sincronizarProjeteis(dt);
    this.sincronizarSimples(this.loots, st.loots, l => this.criarLoot(l));
    this.sincronizarSimples(this.chests, st.chests, b => this.criarBau(b));
    if (st.orbes) this.sincronizarSimples(this.orbes, st.orbes, o => this.criarOrbe(o));
    this.sincronizarAreas();
    this.desenharZona();
    this.apontarChefe();
    this.desenharMira();
  }
}
