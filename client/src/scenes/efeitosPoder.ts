import Phaser from 'phaser';
import { ATLAS } from './sprites';

/**
 * Visual dos poderes (projéteis e áreas), compartilhado pela Arena e pelo Castelo.
 * O tipo do efeito vem do ícone do poder.
 */

export interface VisualProjetil { filhos: Phaser.GameObjects.GameObject[]; giro: Phaser.GameObjects.GameObject | null; rastro: boolean; corRastro: number }

const GELO = ['🧊', '🔱', '❄️'];

export function visualProjetil(scene: Phaser.Scene, p: { raio: number; cor: number; icone: string; inimigo: boolean; vx: number; vy: number }): VisualProjetil {
  const ang = Math.atan2(p.vy, p.vx);
  const f: Phaser.GameObjects.GameObject[] = [];
  const brilho = (escala: number, cor: number, alpha = 0.7) =>
    scene.add.image(0, 0, 'faisca').setScale(escala).setTint(cor).setAlpha(alpha).setBlendMode(Phaser.BlendModes.ADD);
  switch (p.icone) {
    case '➶': case '🎯':
      f.push(scene.add.image(0, 0, ATLAS, 'weapon_arrow').setRotation(ang + Math.PI / 2).setScale(2.2).setTint(p.icone === '🎯' ? 0xffe082 : 0xffffff));
      return { filhos: f, giro: null, rastro: true, corRastro: 0xfff3b0 };
    case '✴️': case '💫': {
      const e = scene.add.image(0, 0, 'estrela').setScale(p.raio / 12).setTint(p.cor);
      return { filhos: [brilho(1, p.cor, 0.4), e], giro: e, rastro: false, corRastro: p.cor };
    }
    case '🔪': {
      const k = scene.add.image(0, 0, ATLAS, 'weapon_knife').setScale(2.2);
      return { filhos: [k], giro: k, rastro: false, corRastro: p.cor };
    }
    case '🪓': {
      const m = scene.add.image(0, 0, ATLAS, 'weapon_throwing_axe').setScale(2.6);
      return { filhos: [m], giro: m, rastro: true, corRastro: 0xcfd8dc };
    }
    case '💣': {
      const b = scene.add.image(0, 0, ATLAS, 'bomb_f0').setScale(2.4);
      const pavio = brilho(0.7, 0xffcc00, 1).setPosition(6, -14);
      scene.tweens.add({ targets: pavio, scale: 1.1, yoyo: true, repeat: -1, duration: 90 });
      return { filhos: [b, pavio], giro: b, rastro: true, corRastro: 0x9e9e9e };
    }
    case '🔥': {
      const g = scene.add.graphics();
      g.fillStyle(0xff3d00, 1).fillCircle(0, 0, p.raio);
      g.fillStyle(0xff9100, 1).fillCircle(-p.raio * 0.15, -p.raio * 0.15, p.raio * 0.7);
      g.fillStyle(0xffe082, 1).fillCircle(-p.raio * 0.25, -p.raio * 0.25, p.raio * 0.35);
      return { filhos: [brilho((p.raio * 4) / 32, 0xff6d00, 0.8), g], giro: null, rastro: true, corRastro: 0xff6d00 };
    }
    case '⚡': {
      const g = scene.add.graphics().setRotation(ang);
      const raio = () => { g.clear(); g.lineStyle(4, 0xfff59d, 1).beginPath(); g.moveTo(-16, 0); for (let x = -10; x <= 16; x += 6) g.lineTo(x, (Math.random() - 0.5) * 10); g.strokePath(); g.lineStyle(1.5, 0xffffff, 1).strokePath(); };
      raio();
      scene.time.addEvent({ delay: 50, loop: true, callback: () => { if (g.active) raio(); } });
      return { filhos: [brilho(1.6, 0xffee58, 0.8), g], giro: null, rastro: true, corRastro: 0xffee58 };
    }
    case '🕸️': {
      const g = scene.add.graphics();
      g.lineStyle(2, 0xffffff, 0.9);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.lineBetween(0, 0, Math.cos(a) * p.raio, Math.sin(a) * p.raio); }
      for (const r of [p.raio * 0.4, p.raio * 0.75, p.raio]) g.strokeCircle(0, 0, r);
      return { filhos: [g], giro: g, rastro: false, corRastro: 0xffffff };
    }
    case '🌱': case '🌿': {
      const g = scene.add.graphics().setRotation(ang);
      g.fillStyle(0x2e7d32, 1).fillTriangle(-p.raio, -p.raio * 0.6, -p.raio, p.raio * 0.6, p.raio * 1.3, 0);
      g.fillStyle(0x81c784, 1).fillTriangle(-p.raio * 0.6, -p.raio * 0.25, -p.raio * 0.6, p.raio * 0.25, p.raio * 0.9, 0);
      return { filhos: [brilho(1.2, 0x66bb6a, 0.5), g], giro: null, rastro: true, corRastro: 0x66bb6a };
    }
    case '✨': {
      const e = scene.add.image(0, 0, 'estrela').setScale(p.raio / 14).setTint(p.cor);
      return { filhos: [brilho(1.4, p.cor, 0.8), e], giro: e, rastro: true, corRastro: p.cor };
    }
  }
  if (GELO.includes(p.icone)) {
    const g = scene.add.graphics().setRotation(ang);
    const r = p.raio;
    g.fillStyle(0x4fc3f7, 1).fillPoints([{ x: r * 1.6, y: 0 }, { x: 0, y: -r * 0.6 }, { x: -r * 1.2, y: 0 }, { x: 0, y: r * 0.6 }], true);
    g.fillStyle(0xe1f5fe, 1).fillPoints([{ x: r * 1.3, y: 0 }, { x: 0, y: -r * 0.3 }, { x: -r * 0.4, y: 0 }], true);
    return { filhos: [brilho(1.5, 0x81d4fa, 0.6), g], giro: null, rastro: true, corRastro: 0xb3e5fc };
  }
  // genérico: orbe brilhante
  const nucleo = scene.add.circle(0, 0, p.raio * 0.75, p.inimigo ? 0x3a0010 : 0xffffff).setStrokeStyle(3, p.cor, 1);
  f.push(brilho((p.raio * 3.2) / 32, p.cor), nucleo);
  if (p.inimigo) f.push(scene.add.circle(0, 0, p.raio * 0.4, p.cor));
  return { filhos: f, giro: null, rastro: true, corRastro: p.cor };
}

// ------------------------------------------------------------------ áreas
interface Area { x: number; y: number; raio: number; cor: number; icone: string }

/** Enfeites fixos da área (nuvem de tempestade, geada, brasas…), dentro do container da área. */
export function enfeiteArea(scene: Phaser.Scene, a: Area): Phaser.GameObjects.GameObject[] {
  switch (a.icone) {
    case '⛈️': {
      const nuvens = [0, 1, 2, 3, 4].map(i => {
        const n = scene.add.image((i - 2) * a.raio * 0.35, -a.raio * 0.55 + (i % 2) * 14, 'nuvem').setScale(a.raio / 110).setTint(0x37304d).setAlpha(0.85);
        scene.tweens.add({ targets: n, x: n.x + 10, yoyo: true, repeat: -1, duration: 900 + i * 120, ease: 'Sine.inOut' });
        return n;
      });
      return [scene.add.circle(0, 0, a.raio, 0x1a1033, 0.25), ...nuvens];
    }
    case '🌨️': case '❄️':
      return [scene.add.circle(0, 0, a.raio, 0xe1f5fe, 0.22)];
    case '☄️':
      return [scene.add.circle(0, 0, a.raio, 0xff3d00, 0.12)];
    case '🌠':
      return [scene.add.circle(0, 0, a.raio, 0x1a1033, 0.2)];
    default:
      return [];
  }
}

/** Intervalo (ms) entre os efeitos de cada tipo de área. */
export function intervaloArea(icone: string) { return icone === '⛈️' ? 150 : icone === '☄️' ? 170 : icone === '🌪️' ? 60 : 110; }

function explosao(scene: Phaser.Scene, x: number, y: number, cor: number, qtd: number, vel: number, tex = 'faisca') {
  const em = scene.add.particles(x, y, tex, { speed: { min: vel * 0.3, max: vel }, lifespan: 380, scale: { start: 0.6, end: 0 }, alpha: { start: 1, end: 0 }, tint: cor, emitting: false, blendMode: tex === 'faisca' ? 'ADD' : 'NORMAL' }).setDepth(4002);
  em.explode(qtd);
  scene.time.delayedCall(450, () => em.destroy());
}
function marca(scene: Phaser.Scene, x: number, y: number, cor: number, r: number) {
  const m = scene.add.ellipse(x, y, r * 2, r * 1.2, cor, 0.4).setDepth(3999);
  scene.tweens.add({ targets: m, alpha: 0, duration: 900, onComplete: () => m.destroy() });
}

/** Um "pulso" do efeito da área: um raio, um meteoro, uma estrela… */
export function efeitoArea(scene: Phaser.Scene, a: Area) {
  const ang = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * a.raio;
  const tx = a.x + Math.cos(ang) * r, ty = a.y + Math.sin(ang) * r;
  switch (a.icone) {
    case '⛈️': {
      // raio em zigue-zague caindo da nuvem
      const g = scene.add.graphics().setDepth(4003);
      const pts: { x: number; y: number }[] = [];
      const topo = a.y - a.raio * 0.6, passos = 7;
      for (let i = 0; i <= passos; i++) pts.push({ x: tx + (i === passos ? 0 : (Math.random() - 0.5) * 40), y: topo + ((ty - topo) * i) / passos });
      const desenhar = (largura: number, cor: number, alpha: number) => { g.lineStyle(largura, cor, alpha).beginPath(); g.moveTo(pts[0].x, pts[0].y); pts.forEach(p => g.lineTo(p.x, p.y)); g.strokePath(); };
      desenhar(10, 0xffee58, 0.35); desenhar(5, 0xfff59d, 1); desenhar(2, 0xffffff, 1);
      if (Math.random() < 0.5) { // galho
        const b = pts[3];
        g.lineStyle(3, 0xfff59d, 0.9).lineBetween(b.x, b.y, b.x + (Math.random() - 0.5) * 60, b.y + 35);
      }
      scene.tweens.add({ targets: g, alpha: { from: 1, to: 0 }, duration: 170, ease: 'Stepped', easeParams: [3], onComplete: () => g.destroy() });
      const clarao = scene.add.image(tx, ty, 'faisca').setScale(2.5).setTint(0xffee58).setBlendMode(Phaser.BlendModes.ADD).setDepth(4002);
      scene.tweens.add({ targets: clarao, scale: 4, alpha: 0, duration: 220, onComplete: () => clarao.destroy() });
      explosao(scene, tx, ty, 0xfff176, 8, 200);
      marca(scene, tx, ty, 0x212121, 14);
      return;
    }
    case '☄️': {
      const pedra = scene.add.container(tx + 130, ty - 250, [
        scene.add.image(0, 0, 'faisca').setScale(2.2).setTint(0xff6d00).setBlendMode(Phaser.BlendModes.ADD),
        scene.add.circle(0, 0, 10, 0x4e342e).setStrokeStyle(3, 0xff9100),
        scene.add.circle(-3, -3, 4, 0x8d6e63),
      ]).setDepth(4003);
      const fogo = scene.add.particles(0, 0, 'faisca', { follow: pedra, lifespan: 260, speed: 20, scale: { start: 0.9, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xffeb3b, 0xff9100, 0xff3d00], frequency: 18, blendMode: 'ADD' }).setDepth(4002);
      scene.tweens.add({
        targets: pedra, x: tx, y: ty, duration: 300, ease: 'Quad.in', onComplete: () => {
          pedra.destroy(); fogo.stop(); scene.time.delayedCall(300, () => fogo.destroy());
          explosao(scene, tx, ty, 0xff9100, 14, 220);
          explosao(scene, tx, ty, 0x6d4c41, 6, 140, 'quadrado');
          const anel = scene.add.circle(tx, ty, 26).setStrokeStyle(4, 0xffab40).setDepth(4002).setScale(0.3);
          scene.tweens.add({ targets: anel, scale: 1.2, alpha: 0, duration: 260, onComplete: () => anel.destroy() });
          marca(scene, tx, ty, 0x3e2723, 18);
        },
      });
      return;
    }
    case '🌠': {
      const estrela = scene.add.image(tx - 150, ty - 220, 'estrela').setScale(0.9).setTint(0xfff59d).setDepth(4003);
      const rastro = scene.add.particles(0, 0, 'estrela', { follow: estrela, lifespan: 300, speed: 10, scale: { start: 0.35, end: 0 }, tint: [0xffffff, 0xffd54f], frequency: 25 }).setDepth(4002);
      scene.tweens.add({ targets: estrela, x: tx, y: ty, angle: 360, duration: 340, onComplete: () => {
        estrela.destroy(); rastro.stop(); scene.time.delayedCall(320, () => rastro.destroy());
        explosao(scene, tx, ty, 0xffd54f, 10, 180, 'estrela');
      } });
      return;
    }
    case '🌨️': case '❄️': {
      const floco = scene.add.image(tx + 30, ty - 120, 'dec_floco').setScale(1).setDepth(4003);
      scene.tweens.add({ targets: floco, x: tx, y: ty, angle: 180, alpha: 0.4, duration: 600, onComplete: () => floco.destroy() });
      if (Math.random() < 0.45) {
        // cristais de gelo brotando do chão
        const g = scene.add.graphics().setPosition(tx, ty).setDepth(4001).setScale(0.1);
        for (const [dx, h, w] of [[-8, 26, 7], [0, 38, 9], [9, 22, 6]]) {
          g.fillStyle(0x81d4fa, 0.95).fillTriangle(dx - w, 0, dx + w, 0, dx, -h);
          g.fillStyle(0xe1f5fe, 0.9).fillTriangle(dx - w * 0.4, -2, dx + w * 0.1, -2, dx, -h + 4);
        }
        scene.tweens.add({ targets: g, scale: 1, duration: 140, ease: 'Back.out', onComplete: () => scene.tweens.add({ targets: g, alpha: 0, delay: 300, duration: 250, onComplete: () => g.destroy() }) });
      }
      return;
    }
    case '🌪️': {
      const a0 = Math.random() * Math.PI * 2, raio = a.raio * (0.4 + Math.random() * 0.6);
      const pedaco = scene.add.image(a.x + Math.cos(a0) * raio, a.y + Math.sin(a0) * raio, Math.random() < 0.5 ? 'quadrado' : 'faisca')
        .setTint(Math.random() < 0.5 ? 0xb0bec5 : a.cor).setScale(0.6).setDepth(4002);
      const giro = { t: 0 };
      scene.tweens.add({ targets: giro, t: 1, duration: 450, onUpdate: () => {
        const ang2 = a0 + giro.t * Math.PI * 2.5, rr = raio * (1 - giro.t * 0.7);
        pedaco.setPosition(a.x + Math.cos(ang2) * rr, a.y + Math.sin(ang2) * rr - giro.t * 30).setAlpha(1 - giro.t);
      }, onComplete: () => pedaco.destroy() });
      return;
    }
    case '🏹': {
      const flecha = scene.add.image(tx + 30, ty - 150, ATLAS, 'weapon_arrow').setScale(2).setRotation(Math.atan2(150, -30) + Math.PI / 2).setDepth(4003);
      scene.tweens.add({ targets: flecha, x: tx, y: ty, duration: 220, onComplete: () => { explosao(scene, tx, ty, 0xd7ccc8, 5, 90, 'quadrado'); scene.tweens.add({ targets: flecha, alpha: 0, delay: 200, duration: 200, onComplete: () => flecha.destroy() }); } });
      return;
    }
    default: {
      const bola = scene.add.image(tx + 50, ty - 170, 'faisca').setTint(a.cor).setScale(1.3).setBlendMode(Phaser.BlendModes.ADD).setDepth(4003);
      scene.tweens.add({ targets: bola, x: tx, y: ty, duration: 260, onComplete: () => { bola.destroy(); explosao(scene, tx, ty, a.cor, 8, 150); } });
    }
  }
}
