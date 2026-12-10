import Phaser from 'phaser';
import type { Room } from 'colyseus.js';
import { CLASSES, COR_RARIDADE, RAIO_JOGADOR, TEMAS, TEMA_ARENA, mulberry32, pick, type ClassId, type FxMsg } from '@rpg/shared';

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const TXT_FONT = '"Trebuchet MS","Segoe UI",sans-serif';

interface Vis { c: Phaser.GameObjects.Container; x: number; y: number; visto: boolean }
interface PlayerVis extends Vis {
  corpo: Phaser.GameObjects.Arc; icone: Phaser.GameObjects.Text; nome: Phaser.GameObjects.Text;
  vida: Phaser.GameObjects.Graphics; extra: Phaser.GameObjects.Text; anel: Phaser.GameObjects.Arc;
  clones: Phaser.GameObjects.Text[]; classe: string; efeitos: string; cor: string;
}
interface MonsterVis extends Vis { icone: Phaser.GameObjects.Text; vida: Phaser.GameObjects.Graphics; extra: Phaser.GameObjects.Text; efeitos: string }
interface ProjVis extends Vis { vx: number; vy: number }

export type Modo = 'jogador' | 'telao';

const emoji = (scene: Phaser.Scene, x: number, y: number, txt: string, tamanho: number) =>
  scene.add.text(x, y, txt, { fontFamily: EMOJI_FONT, fontSize: `${tamanho}px` }).setOrigin(0.5);

const corNum = (hex: string) => Phaser.Display.Color.HexStringToColor(hex).color;

export class WorldScene extends Phaser.Scene {
  room!: Room;
  meuId = '';
  modo: Modo = 'jogador';
  input2 = { x: 0, y: 0 };
  private chave = '';
  private chao?: Phaser.GameObjects.TileSprite;
  private decor: Phaser.GameObjects.GameObject[] = [];
  private obst = new Map<string, Phaser.GameObjects.Container>();
  private players = new Map<string, PlayerVis>();
  private monsters = new Map<string, MonsterVis>();
  private projs = new Map<string, ProjVis>();
  private loots = new Map<string, Vis>();
  private chests = new Map<string, Vis>();
  private areas = new Map<string, Vis & { proxMeteoro: number }>();
  private zona!: Phaser.GameObjects.Graphics;
  private zonaDesenhada = '';
  private alvoCamera!: Phaser.GameObjects.Zone;
  private predito = { x: 0, y: 0, ok: false };

  constructor() { super('mundo'); }

  iniciar(room: Room, meuId: string, modo: Modo) {
    this.room = room;
    this.meuId = meuId;
    this.modo = modo;
    room.onMessage('fx', (lista: FxMsg[]) => lista.forEach(f => this.efeito(f)));
  }

  create() {
    this.zona = this.add.graphics().setDepth(900);
    this.alvoCamera = this.add.zone(0, 0, 1, 1);
    this.cameras.main.setBackgroundColor('#2b1d4e');
    this.scale.on('resize', () => this.ajustarZoom());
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

    const tema = st.tema < TEMAS.length ? TEMAS[st.tema] : TEMA_ARENA;
    const texKey = `chao${st.tema}`;
    if (!this.textures.exists(texKey)) {
      const g = this.make.graphics({}, false);
      g.fillStyle(tema.chao).fillRect(0, 0, 128, 128);
      g.fillStyle(tema.chao2).fillRect(0, 0, 64, 64).fillRect(64, 64, 64, 64);
      g.fillStyle(0xffffff, 0.05).fillCircle(32, 32, 10).fillCircle(96, 96, 8);
      g.generateTexture(texKey, 128, 128);
      g.destroy();
    }
    this.chao = this.add.tileSprite(0, 0, st.mapaW, st.mapaH, texKey).setOrigin(0).setDepth(-10);
    const borda = this.add.graphics().setDepth(-9);
    borda.lineStyle(10, 0x1a1033, 0.8).strokeRect(0, 0, st.mapaW, st.mapaH);
    this.decor.push(borda);
    const rng = mulberry32(st.mapaSeed + 99);
    for (let i = 0; i < (st.mapaW * st.mapaH) / 30000; i++) {
      const d = emoji(this, rng() * st.mapaW, rng() * st.mapaH, pick(rng, tema.decoracao), 18 + rng() * 10).setAlpha(0.55).setDepth(-8);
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
    this.room.state.obstaculos.forEach((o: any) => {
      vistos.add(o.id);
      if (this.obst.has(o.id)) return;
      const sombra = this.add.ellipse(0, o.r * 0.55, o.r * 1.8, o.r * 0.7, 0x000000, 0.25);
      const ic = emoji(this, 0, 0, o.icone, o.r * 2.1);
      const c = this.add.container(o.x, o.y, [sombra, ic]).setDepth(o.y);
      if (o.temp) {
        c.setScale(0.2);
        this.tweens.add({ targets: c, scale: 1, duration: 200, ease: 'Back.out' });
      }
      this.obst.set(o.id, c);
    });
    for (const [id, c] of this.obst) if (!vistos.has(id)) { c.destroy(); this.obst.delete(id); }
  }

  // ------------------------------------------------------------------ entidades
  private criarJogador(p: any): PlayerVis {
    const sombra = this.add.ellipse(0, 18, 40, 14, 0x000000, 0.3);
    const anel = this.add.circle(0, 0, RAIO_JOGADOR + 8).setStrokeStyle(4, 0x64b5f6).setVisible(false);
    const corpo = this.add.circle(0, 0, RAIO_JOGADOR, corNum(p.cor)).setStrokeStyle(3, 0xffffff, 0.9);
    const icone = emoji(this, 0, -2, CLASSES[p.classe as ClassId]?.icone ?? '🙂', 28);
    const nome = this.add.text(0, -52, p.nome, { fontFamily: TXT_FONT, fontSize: '15px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 4 }).setOrigin(0.5);
    const vida = this.add.graphics();
    const extra = emoji(this, 18, -22, '', 18);
    const clones = [0, 1, 2].map(() => emoji(this, 0, 0, CLASSES[p.classe as ClassId]?.icone ?? '', 26).setAlpha(0.45).setVisible(false));
    const c = this.add.container(p.x, p.y, [sombra, ...clones, anel, corpo, icone, extra, vida, nome]);
    if (p.id === this.meuId) {
      const seta = this.add.triangle(0, -72, 0, 0, 14, 0, 7, 10, 0xffc21a);
      c.add(seta);
      this.tweens.add({ targets: seta, y: -66, yoyo: true, repeat: -1, duration: 500 });
    }
    return { c, x: p.x, y: p.y, visto: true, corpo, icone, nome, vida, extra, anel, clones, classe: p.classe, efeitos: '', cor: p.cor };
  }

  private desenharVida(g: Phaser.GameObjects.Graphics, y: number, larg: number, pct: number, cor = 0x39d98a) {
    g.clear();
    g.fillStyle(0x000000, 0.6).fillRoundedRect(-larg / 2 - 2, y - 2, larg + 4, 10, 4);
    g.fillStyle(pct > 0.3 ? cor : 0xff5a6e).fillRoundedRect(-larg / 2, y, Math.max(0, larg * pct), 6, 3);
  }

  private sincronizarJogadores(dt: number) {
    const st = this.room.state;
    for (const v of this.players.values()) v.visto = false;
    st.players.forEach((p: any, id: string) => {
      let v = this.players.get(id);
      if (!v) { v = this.criarJogador(p); this.players.set(id, v); }
      v.visto = true;
      if (v.classe !== p.classe || v.cor !== p.cor) {
        v.classe = p.classe; v.cor = p.cor;
        v.icone.setText(CLASSES[p.classe as ClassId]?.icone ?? '🙂');
        v.clones.forEach(cl => cl.setText(CLASSES[p.classe as ClassId]?.icone ?? ''));
        v.corpo.setFillStyle(corNum(p.cor));
      }
      v.nome.setText(p.nome);

      // posição: predição para mim, interpolação para os outros
      const eu = id === this.meuId && this.modo === 'jogador';
      const ef: string = p.efeitos;
      if (eu && p.vivo && !p.fantasma && !/congelado|preso|protegido/.test(ef) && st.etapa !== 'lobby') {
        if (!this.predito.ok) this.predito = { x: p.x, y: p.y, ok: true };
        let vel = p.vel * (ef.includes('lento') ? 0.5 : 1);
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

      // aparência
      const visivel = p.vivo || p.fantasma;
      v.c.setVisible(visivel && st.etapa !== 'lobby');
      if (p.fantasma) {
        v.icone.setText('👻'); v.corpo.setVisible(false); v.c.setAlpha(0.55); v.vida.clear();
      } else {
        v.corpo.setVisible(true);
        let alpha = 1;
        if (ef.includes('invis')) alpha = eu ? 0.35 : 0.08;
        if (ef.includes('invul')) alpha *= 0.6 + 0.4 * Math.sin(this.time.now / 60);
        if (!p.conectado) alpha *= 0.4;
        v.c.setAlpha(alpha);
        v.icone.setText(ef.includes('urso') ? '🐻' : CLASSES[p.classe as ClassId]?.icone ?? '🙂');
        v.c.setScale(ef.includes('urso') ? 1.35 : 1);
        this.desenharVida(v.vida, -40, 48, p.vida / Math.max(1, p.vidaMax));
      }
      if (v.efeitos !== ef) {
        v.efeitos = ef;
        v.anel.setVisible(ef.includes('escudo') || ef.includes('preso'));
        v.anel.setStrokeStyle(4, ef.includes('preso') ? 0x2e7d32 : 0x64b5f6);
        const extra = ef.includes('protegido') ? '❓' : ef.includes('congelado') ? '🧊' : ef.includes('preso') ? '🌿' : ef.includes('lento') ? '🐌' : '';
        v.extra.setText(!p.conectado ? '📵' : extra);
        v.corpo.setFillStyle(ef.includes('congelado') ? 0xaee4ff : corNum(p.cor));
      }
      const comClones = ef.includes('clones') && !p.fantasma;
      v.clones.forEach((cl, i) => {
        cl.setVisible(comClones);
        if (comClones) {
          const a = this.time.now / 300 + (i / 3) * Math.PI * 2;
          cl.setPosition(Math.cos(a) * 36, Math.sin(a) * 36);
        }
      });
    });
    for (const [id, v] of this.players) if (!v.visto) { v.c.destroy(); this.players.delete(id); }
  }

  private sincronizarMonstros(dt: number) {
    for (const v of this.monsters.values()) v.visto = false;
    this.room.state.monsters.forEach((m: any, id: string) => {
      let v = this.monsters.get(id);
      if (!v) {
        const sombra = this.add.ellipse(0, m.raio * 0.8, m.raio * 1.8, m.raio * 0.6, 0x000000, 0.3);
        const icone = emoji(this, 0, 0, m.icone, m.raio * 2);
        const vida = this.add.graphics();
        const extra = emoji(this, m.raio * 0.8, -m.raio, '', 16);
        const c = this.add.container(m.x, m.y, [sombra, icone, vida, extra]).setScale(0.1);
        this.tweens.add({ targets: c, scale: 1, duration: 250, ease: 'Back.out' });
        v = { c, x: m.x, y: m.y, visto: true, icone, vida, extra, efeitos: '' };
        this.monsters.set(id, v);
      }
      v.visto = true;
      const k = Math.min(1, dt * 12);
      const dx = m.x - v.x;
      v.x += dx * k; v.y += (m.y - v.y) * k;
      if (Math.abs(dx) > 0.5) v.icone.setFlipX(dx > 0);
      v.icone.setY(Math.sin(this.time.now / 160 + v.x) * 2);
      v.c.setPosition(v.x, v.y).setDepth(v.y);
      if (m.vida < m.vidaMax) this.desenharVida(v.vida, -m.raio - 14, m.raio * 1.6, m.vida / m.vidaMax, 0xffa726);
      if (v.efeitos !== m.efeitos) {
        v.efeitos = m.efeitos;
        v.extra.setText(m.efeitos.includes('congelado') ? '🧊' : m.efeitos.includes('preso') ? '🌿' : m.efeitos.includes('lento') ? '🐌' : '');
        v.icone.setTint(m.efeitos.includes('congelado') ? 0x99ddff : 0xffffff);
      }
    });
    for (const [id, v] of this.monsters) if (!v.visto) { v.c.destroy(); this.monsters.delete(id); }
  }

  private sincronizarProjeteis(dt: number) {
    for (const v of this.projs.values()) v.visto = false;
    this.room.state.projs.forEach((p: any, id: string) => {
      let v = this.projs.get(id);
      if (!v) {
        const brilho = this.add.circle(0, 0, p.raio * 1.6, p.cor, 0.3);
        const nucleo = this.add.circle(0, 0, p.raio, p.cor).setStrokeStyle(2, 0xffffff, 0.8);
        const filhos: Phaser.GameObjects.GameObject[] = [brilho, nucleo];
        if (p.raio >= 14 && p.icone) filhos.push(emoji(this, 0, 0, p.icone, p.raio * 2));
        if (p.inimigo) nucleo.setStrokeStyle(2, 0x000000, 0.6);
        const c = this.add.container(p.x, p.y, filhos).setDepth(5000);
        if (p.raio >= 25) c.setAlpha(0.5); // golpe corpo a corpo
        v = { c, x: p.x, y: p.y, visto: true, vx: p.vx, vy: p.vy };
        this.projs.set(id, v);
      }
      v.visto = true;
      v.x += v.vx * dt; v.y += v.vy * dt;
      v.x += (p.x - v.x) * 0.3; v.y += (p.y - v.y) * 0.3;
      v.c.setPosition(v.x, v.y);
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
    const cor = corNum(COR_RARIDADE[l.raridade as keyof typeof COR_RARIDADE] ?? '#ffffff');
    const brilho = this.add.circle(0, 0, 22, cor, 0.35).setStrokeStyle(3, cor);
    const ic = emoji(this, 0, 0, l.icone, 26);
    const c = this.add.container(l.x, l.y, [brilho, ic]).setDepth(l.y - 1);
    this.tweens.add({ targets: ic, y: -6, yoyo: true, repeat: -1, duration: 600, ease: 'Sine.inOut' });
    this.tweens.add({ targets: brilho, scale: 1.25, alpha: 0.6, yoyo: true, repeat: -1, duration: 700 });
    return c;
  }

  private criarBau(b: any) {
    const brilho = this.add.circle(0, 0, 36, 0xffc21a, 0.3).setStrokeStyle(4, 0xffe066);
    const ic = emoji(this, 0, 0, '🎁', 44);
    const q = emoji(this, 0, -44, '❓', 22);
    const c = this.add.container(b.x, b.y, [brilho, ic, q]).setDepth(b.y);
    this.tweens.add({ targets: brilho, scale: 1.4, alpha: 0.1, repeat: -1, duration: 900 });
    this.tweens.add({ targets: q, y: -52, yoyo: true, repeat: -1, duration: 500 });
    return c;
  }

  private sincronizarAreas() {
    for (const v of this.areas.values()) v.visto = false;
    this.room.state.areas.forEach((a: any, id: string) => {
      let v = this.areas.get(id);
      if (!v) {
        const circ = this.add.circle(0, 0, a.raio, a.cor, 0.18).setStrokeStyle(4, a.cor, 0.8);
        const ic = emoji(this, 0, 0, a.icone, 48);
        const c = this.add.container(a.x, a.y, [circ, ic]).setDepth(4000).setScale(0.3);
        this.tweens.add({ targets: c, scale: 1, duration: 200 });
        this.tweens.add({ targets: ic, angle: 360, repeat: -1, duration: 900 });
        v = { c, x: a.x, y: a.y, visto: true, proxMeteoro: 0 };
        this.areas.set(id, v);
      }
      v.visto = true;
      v.c.setPosition(a.x, a.y);
      if (this.time.now > v.proxMeteoro) {
        v.proxMeteoro = this.time.now + 120;
        const ang = Math.random() * Math.PI * 2, r = Math.random() * a.raio;
        const tx = a.x + Math.cos(ang) * r, ty = a.y + Math.sin(ang) * r;
        const m = emoji(this, tx + 40, ty - 160, a.icone, 26).setDepth(4001);
        this.tweens.add({ targets: m, x: tx, y: ty, duration: 260, onComplete: () => {
          m.destroy();
          const puf = this.add.circle(tx, ty, 10, a.cor, 0.7).setDepth(4001);
          this.tweens.add({ targets: puf, scale: 3, alpha: 0, duration: 250, onComplete: () => puf.destroy() });
        } });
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
  efeito(f: FxMsg) {
    switch (f.t) {
      case 'dano': {
        const t = this.add.text(f.x + (Math.random() - 0.5) * 20, f.y, f.cura ? `+${f.v} 💚` : `${f.v}⭐`, {
          fontFamily: TXT_FONT, fontSize: f.cura ? '20px' : '22px', fontStyle: 'bold', color: f.cura ? '#7dffb0' : '#fff3a0', stroke: '#2b1d4e', strokeThickness: 5,
        }).setOrigin(0.5).setDepth(9000);
        this.tweens.add({ targets: t, y: f.y - 50, alpha: 0, scale: 1.3, duration: 800, ease: 'Cubic.out', onComplete: () => t.destroy() });
        break;
      }
      case 'explosao': {
        const c = this.add.circle(f.x, f.y, f.r, f.cor, 0.5).setDepth(8000).setScale(0.2);
        const e = emoji(this, f.x, f.y, '💥', 50).setDepth(8001);
        this.tweens.add({ targets: c, scale: 1, alpha: 0, duration: 380, onComplete: () => c.destroy() });
        this.tweens.add({ targets: e, scale: 1.6, alpha: 0, duration: 420, onComplete: () => e.destroy() });
        break;
      }
      case 'cura': {
        const c = this.add.circle(f.x, f.y, f.r, 0x69f0ae, 0.25).setStrokeStyle(5, 0x69f0ae).setDepth(8000).setScale(0.1);
        this.tweens.add({ targets: c, scale: 1, alpha: 0, duration: 600, onComplete: () => c.destroy() });
        for (let i = 0; i < 6; i++) {
          const s = emoji(this, f.x + (Math.random() - 0.5) * f.r, f.y + (Math.random() - 0.5) * f.r, '✨', 20).setDepth(8001);
          this.tweens.add({ targets: s, y: s.y - 40, alpha: 0, duration: 700, onComplete: () => s.destroy() });
        }
        break;
      }
      case 'poder': {
        const s = emoji(this, f.x, f.y, f.icone, 34).setDepth(9000).setScale(0.3);
        this.tweens.add({ targets: s, scale: 1.3, y: f.y - 20, alpha: 0, duration: 700, ease: 'Back.out', onComplete: () => s.destroy() });
        break;
      }
      case 'dash': {
        const passos = 6;
        for (let i = 0; i < passos; i++) {
          const x = f.x1 + ((f.x2 - f.x1) * i) / passos, y = f.y1 + ((f.y2 - f.y1) * i) / passos;
          const c = this.add.circle(x, y, 16, f.cor, 0.5).setDepth(3000);
          this.tweens.add({ targets: c, alpha: 0, scale: 0.3, duration: 300 + i * 40, onComplete: () => c.destroy() });
        }
        break;
      }
      case 'queda': {
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const s = emoji(this, f.x, f.y, i % 2 ? '⭐' : '✨', 22).setDepth(8000);
          this.tweens.add({ targets: s, x: f.x + Math.cos(a) * 50, y: f.y + Math.sin(a) * 50, alpha: 0, angle: 180, duration: 600, onComplete: () => s.destroy() });
        }
        const p = emoji(this, f.x, f.y, '💫', 36).setDepth(8001);
        this.tweens.add({ targets: p, scale: 1.8, alpha: 0, duration: 600, onComplete: () => p.destroy() });
        break;
      }
      case 'levelup': {
        const t = this.add.text(f.x, f.y, f.texto, { fontFamily: TXT_FONT, fontSize: '17px', fontStyle: 'bold', color: '#ffe066', stroke: '#2b1d4e', strokeThickness: 5 }).setOrigin(0.5).setDepth(9000);
        this.tweens.add({ targets: t, y: f.y - 40, alpha: 0, duration: 1400, onComplete: () => t.destroy() });
        break;
      }
    }
  }

  update(_t: number, dtMs: number) {
    if (!this.room?.state?.players) return;
    const dt = Math.min(dtMs, 100) / 1000;
    const st = this.room.state;
    if (st.etapa === 'lobby') { this.cameras.main.setVisible(false); return; }
    this.cameras.main.setVisible(true);
    this.montarMapa();
    this.sincronizarObstaculos();
    this.sincronizarJogadores(dt);
    this.sincronizarMonstros(dt);
    this.sincronizarProjeteis(dt);
    this.sincronizarSimples(this.loots, st.loots, l => this.criarLoot(l));
    this.sincronizarSimples(this.chests, st.chests, b => this.criarBau(b));
    this.sincronizarAreas();
    this.desenharZona();
  }
}
