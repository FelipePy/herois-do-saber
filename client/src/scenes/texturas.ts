import Phaser from 'phaser';
import { mulberry32 } from '@rpg/shared';

/**
 * Texturas desenhadas por código (canvas 2D): obstáculos, decoração do chão e partículas.
 * Obstáculos: tela de 128x160 com a base do objeto em (64, 120) e "raio de referência" 40.
 */
export const OBST_W = 128, OBST_H = 160, OBST_BASE_Y = 120, OBST_RAIO = 40;

type Ctx = CanvasRenderingContext2D;

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
function tom(c: number, f: number): string {
  // f > 0 clareia, f < 0 escurece
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const m = (v: number) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

function canvas(scene: Phaser.Scene, key: string, w: number, h: number, desenhar: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h);
  if (!t) return;
  const ctx = t.getContext();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  desenhar(ctx);
  t.refresh();
}

function circ(ctx: Ctx, x: number, y: number, r: number, cor: string | CanvasGradient, contorno?: string, lw = 3) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = cor;
  ctx.fill();
  if (contorno) { ctx.strokeStyle = contorno; ctx.lineWidth = lw; ctx.stroke(); }
}

function poli(ctx: Ctx, pts: [number, number][], cor: string | CanvasGradient, contorno?: string, lw = 3) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = cor;
  ctx.fill();
  if (contorno) { ctx.strokeStyle = contorno; ctx.lineWidth = lw; ctx.stroke(); }
}

function retArred(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const CONTORNO = 'rgba(20,12,30,0.55)';

// ------------------------------------------------------------------ obstáculos
function arvore(ctx: Ctx, seed: number) {
  const rng = mulberry32(seed);
  // tronco
  poli(ctx, [[54, 122], [57, 88], [71, 88], [74, 122], [82, 126], [46, 126]], '#6d4c33', CONTORNO);
  ctx.fillStyle = '#8a6242';
  ctx.fillRect(59, 92, 4, 28);
  // copa
  const verdes = ['#2e7d32', '#388e3c', '#43a047'];
  const bolas: [number, number, number][] = [[64, 70, 34], [36, 82, 24], [92, 82, 24], [48, 50, 24], [80, 50, 24], [64, 34, 22]];
  for (const [x, y, r] of bolas) circ(ctx, x, y, r + 2, CONTORNO);
  bolas.forEach(([x, y, r], i) => circ(ctx, x, y, r, verdes[i % 2]));
  for (const [x, y, r] of bolas) circ(ctx, x - r * 0.25, y - r * 0.3, r * 0.6, verdes[2]);
  for (const [x, y, r] of bolas.slice(3)) circ(ctx, x - r * 0.35, y - r * 0.4, r * 0.25, '#66bb6a');
  // frutinhas
  if (rng() < 0.6) for (let i = 0; i < 5; i++) circ(ctx, 36 + rng() * 56, 40 + rng() * 50, 3.5, '#ff5252', CONTORNO, 1.5);
}

function pinheiro(ctx: Ctx, neve: boolean) {
  poli(ctx, [[58, 126], [58, 104], [70, 104], [70, 126]], '#5d4037', CONTORNO);
  const andares: [number, number, number][] = [[108, 46, 26], [80, 38, 26], [54, 28, 24]];
  andares.forEach(([base, larg, alt], i) => {
    const topo = base - alt - 18;
    poli(ctx, [[64, topo], [64 - larg, base], [64 + larg, base]], i % 2 ? '#2e7d32' : '#1b5e20', CONTORNO);
    poli(ctx, [[64, topo], [64 - larg, base], [58, base - 4]], 'rgba(255,255,255,0.12)');
    if (neve) poli(ctx, [[64, topo], [64 - larg * 0.45, topo + alt * 0.55], [64 - larg * 0.1, topo + alt * 0.45], [64 + larg * 0.15, topo + alt * 0.6], [64 + larg * 0.45, topo + alt * 0.5]], '#f5fbff');
  });
  if (!neve) circ(ctx, 64, 12, 5, '#ffe066', CONTORNO, 2);
}

function pedra(ctx: Ctx, base: number, seed: number, extra?: 'neve' | 'lava' | 'musgo') {
  const rng = mulberry32(seed);
  const pts: [number, number][] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / (n - 1)) * Math.PI;
    const r = 0.85 + rng() * 0.2;
    pts.push([64 + Math.cos(a) * 46 * r, 112 + Math.sin(a) * 52 * r]);
  }
  pts.push([108, 120], [94, 128], [34, 128], [20, 120]);
  const g = ctx.createLinearGradient(30, 60, 100, 128);
  g.addColorStop(0, tom(base, 0.25));
  g.addColorStop(1, tom(base, -0.35));
  poli(ctx, pts, g, CONTORNO, 3.5);
  // facetas
  poli(ctx, [[40, 90], [58, 70], [76, 76], [64, 98]], tom(base, 0.35));
  poli(ctx, [[76, 76], [98, 92], [88, 116], [64, 98]], tom(base, -0.15));
  ctx.strokeStyle = tom(base, -0.45);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(52, 104); ctx.lineTo(60, 112); ctx.lineTo(56, 122); ctx.stroke();
  if (extra === 'neve') {
    poli(ctx, [[30, 92], [44, 74], [58, 66], [78, 70], [96, 84], [86, 88], [70, 80], [52, 82], [40, 94]], '#f5fbff');
  } else if (extra === 'lava') {
    ctx.shadowColor = '#ff6d00'; ctx.shadowBlur = 10;
    ctx.strokeStyle = '#ffab40'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(40, 100); ctx.lineTo(56, 92); ctx.lineTo(64, 104); ctx.lineTo(82, 96); ctx.lineTo(92, 108); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(64, 104); ctx.lineTo(62, 122); ctx.stroke();
    ctx.shadowBlur = 0;
  } else if (extra === 'musgo') {
    for (let i = 0; i < 4; i++) circ(ctx, 44 + rng() * 40, 74 + rng() * 14, 5 + rng() * 4, 'rgba(104,159,56,0.9)');
  }
}

function estalagmite(ctx: Ctx) {
  const cones: [number, number, number][] = [[46, 30, 70], [80, 26, 56], [64, 20, 96]];
  for (const [x, w, h] of cones) {
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, '#b0a6c8'); g.addColorStop(1, '#5d5470');
    poli(ctx, [[x, 124 - h], [x - w, 126], [x + w, 126]], g, CONTORNO);
    poli(ctx, [[x, 124 - h], [x - w * 0.45, 126], [x - w * 0.1, 126]], 'rgba(255,255,255,0.18)');
  }
}

function cristal(ctx: Ctx, c1: number, c2: number) {
  const brilho = ctx.createRadialGradient(64, 96, 4, 64, 96, 60);
  brilho.addColorStop(0, `${hex(c1)}88`); brilho.addColorStop(1, `${hex(c1)}00`);
  ctx.fillStyle = brilho; ctx.fillRect(0, 30, 128, 110);
  const shard = (x: number, y: number, w: number, h: number, cor: number, inc: number) => {
    const pts: [number, number][] = [[x + inc, y - h], [x + w / 2, y - h + 14], [x + w / 2, y], [x - w / 2, y], [x - w / 2, y - h + 14]];
    poli(ctx, pts, tom(cor, -0.1), CONTORNO, 3);
    poli(ctx, [[x + inc, y - h], [x - w / 2, y - h + 14], [x - w / 2, y], [x, y]], tom(cor, 0.35));
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - w / 4, y - h + 20); ctx.lineTo(x - w / 4, y - 10); ctx.stroke();
  };
  shard(42, 124, 22, 52, c2, -6);
  shard(88, 124, 22, 58, c2, 6);
  shard(64, 126, 28, 86, c1, 0);
}

function cacto(ctx: Ctx) {
  const verde = '#43a047', escuro = '#2e7d32';
  const braco = (x: number, y: number, dir: number) => {
    ctx.beginPath();
    ctx.moveTo(64, y + 18);
    ctx.lineTo(x, y + 18);
    ctx.lineTo(x, y - 14);
    ctx.strokeStyle = CONTORNO; ctx.lineWidth = 20; ctx.stroke();
    ctx.strokeStyle = verde; ctx.lineWidth = 14; ctx.stroke();
    circ(ctx, x, y - 14, 7, verde);
    void dir;
  };
  braco(34, 70, -1);
  braco(96, 58, 1);
  retArred(ctx, 48, 28, 32, 100, 16);
  ctx.fillStyle = verde; ctx.fill(); ctx.strokeStyle = CONTORNO; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = escuro; ctx.lineWidth = 3;
  for (const x of [57, 64, 71]) { ctx.beginPath(); ctx.moveTo(x, 36); ctx.lineTo(x, 122); ctx.stroke(); }
  ctx.fillStyle = '#fff8e1';
  for (let y = 40; y < 120; y += 14) { ctx.fillRect(52, y, 2, 2); ctx.fillRect(74, y + 6, 2, 2); }
  circ(ctx, 64, 26, 7, '#ff80ab', CONTORNO, 2);
  circ(ctx, 64, 26, 3, '#ffeb3b');
}

function vaso(ctx: Ctx) {
  const g = ctx.createLinearGradient(30, 0, 100, 0);
  g.addColorStop(0, '#e08a55'); g.addColorStop(1, '#8d4a24');
  ctx.beginPath();
  ctx.moveTo(52, 62);
  ctx.bezierCurveTo(24, 76, 26, 118, 48, 126);
  ctx.lineTo(80, 126);
  ctx.bezierCurveTo(102, 118, 104, 76, 76, 62);
  ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = CONTORNO; ctx.lineWidth = 3; ctx.stroke();
  poli(ctx, [[54, 62], [52, 50], [76, 50], [74, 62]], '#b5652f', CONTORNO);
  retArred(ctx, 46, 44, 36, 8, 4); ctx.fillStyle = '#c9773e'; ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#ffe0b2'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(36, 92); ctx.lineTo(92, 92); ctx.stroke();
  ctx.beginPath();
  for (let x = 40; x <= 88; x += 8) { ctx.moveTo(x, 100); ctx.lineTo(x + 4, 106); ctx.lineTo(x + 8, 100); }
  ctx.stroke();
}

function caixote(ctx: Ctx) {
  retArred(ctx, 30, 70, 68, 56, 4);
  ctx.fillStyle = '#a1693a'; ctx.fill(); ctx.strokeStyle = CONTORNO; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.strokeStyle = '#7b4a24'; ctx.lineWidth = 2;
  for (const y of [84, 98, 112]) { ctx.beginPath(); ctx.moveTo(34, y); ctx.lineTo(94, y); ctx.stroke(); }
  ctx.strokeStyle = '#d29a5f'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(36, 76); ctx.lineTo(92, 120); ctx.moveTo(92, 76); ctx.lineTo(36, 120); ctx.stroke();
  ctx.strokeStyle = '#d29a5f'; ctx.lineWidth = 5;
  ctx.strokeRect(33, 73, 62, 50);
  ctx.fillStyle = '#5d4037';
  for (const [x, y] of [[36, 76], [92, 76], [36, 120], [92, 120]]) ctx.fillRect(x - 2, y - 2, 4, 4);
}

function arbusto(ctx: Ctx, seed: number) {
  const rng = mulberry32(seed);
  const bolas: [number, number, number][] = [[64, 100, 28], [40, 108, 20], [88, 108, 20], [52, 86, 20], [78, 86, 20]];
  for (const [x, y, r] of bolas) circ(ctx, x, y, r + 2, CONTORNO);
  for (const [x, y, r] of bolas) circ(ctx, x, y, r, '#558b2f');
  for (const [x, y, r] of bolas) circ(ctx, x - r * 0.25, y - r * 0.3, r * 0.55, '#7cb342');
  for (let i = 0; i < 6; i++) circ(ctx, 38 + rng() * 52, 84 + rng() * 32, 3.5, i % 2 ? '#e040fb' : '#ff5252', CONTORNO, 1.2);
}

function blocoGelo(ctx: Ctx) {
  const g = ctx.createLinearGradient(30, 50, 100, 128);
  g.addColorStop(0, 'rgba(225,245,254,0.95)'); g.addColorStop(1, 'rgba(79,195,247,0.9)');
  poli(ctx, [[30, 80], [50, 60], [98, 60], [98, 112], [78, 128], [30, 128]], g, 'rgba(1,87,155,0.6)', 3);
  poli(ctx, [[30, 80], [50, 60], [98, 60], [78, 80]], 'rgba(255,255,255,0.65)');
  poli(ctx, [[78, 80], [98, 60], [98, 112], [78, 128]], 'rgba(2,119,189,0.35)');
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(38, 92); ctx.lineTo(38, 118); ctx.moveTo(46, 90); ctx.lineTo(46, 100); ctx.stroke();
  ctx.strokeStyle = 'rgba(1,87,155,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(56, 96); ctx.lineTo(64, 104); ctx.lineTo(60, 114); ctx.stroke();
}

function coluna(ctx: Ctx) {
  const g = ctx.createLinearGradient(44, 0, 84, 0);
  g.addColorStop(0, '#f3eefc'); g.addColorStop(1, '#a99bc9');
  retArred(ctx, 34, 114, 60, 14, 3); ctx.fillStyle = '#c5b8e8'; ctx.fill(); ctx.strokeStyle = CONTORNO; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = g; ctx.fillRect(44, 30, 40, 86); ctx.strokeRect(44, 30, 40, 86);
  ctx.strokeStyle = 'rgba(80,60,120,0.35)'; ctx.lineWidth = 2;
  for (const x of [52, 60, 68, 76]) { ctx.beginPath(); ctx.moveTo(x, 34); ctx.lineTo(x, 112); ctx.stroke(); }
  retArred(ctx, 36, 18, 56, 14, 3); ctx.fillStyle = '#e6def8'; ctx.fill(); ctx.strokeStyle = CONTORNO; ctx.lineWidth = 3; ctx.stroke();
  poli(ctx, [[40, 18], [64, 8], [88, 18]], '#d1c4f0', CONTORNO);
}

function estatua(ctx: Ctx) {
  retArred(ctx, 36, 92, 56, 36, 4); ctx.fillStyle = '#7e6aa8'; ctx.fill(); ctx.strokeStyle = CONTORNO; ctx.lineWidth = 3; ctx.stroke();
  retArred(ctx, 30, 86, 68, 10, 3); ctx.fillStyle = '#9b87c6'; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe066'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('★', 64, 116);
  const g = ctx.createRadialGradient(58, 48, 4, 64, 56, 30);
  g.addColorStop(0, '#fffde7'); g.addColorStop(0.4, '#ffd54f'); g.addColorStop(1, '#ff8f00');
  ctx.shadowColor = '#ffc21a'; ctx.shadowBlur = 18;
  circ(ctx, 64, 56, 26, '#ffc21a');
  ctx.shadowBlur = 0;
  circ(ctx, 64, 56, 24, g, CONTORNO, 3);
  poli(ctx, [[50, 86], [56, 76], [72, 76], [78, 86]], '#9b87c6', CONTORNO);
}

function muralha(ctx: Ctx) {
  retArred(ctx, 24, 66, 80, 62, 10);
  const g = ctx.createLinearGradient(0, 66, 0, 128);
  g.addColorStop(0, '#a1a1a1'); g.addColorStop(1, '#5f5f5f');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = CONTORNO; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(40,40,40,0.5)'; ctx.lineWidth = 2;
  for (const y of [86, 106]) { ctx.beginPath(); ctx.moveTo(26, y); ctx.lineTo(102, y); ctx.stroke(); }
  for (const [x, y1, y2] of [[50, 66, 86], [80, 66, 86], [38, 86, 106], [66, 86, 106], [92, 86, 106], [54, 106, 128], [82, 106, 128]]) {
    ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke();
  }
  retArred(ctx, 26, 66, 76, 10, 6); ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill();
  for (const x of [34, 60, 88]) circ(ctx, x, 70, 5, 'rgba(124,179,66,0.85)');
}

const OBSTACULOS: Record<string, (ctx: Ctx) => void> = {
  arvore: c => arvore(c, 1), arvore2: c => arvore(c, 7),
  pinheiro: c => pinheiro(c, false), pinheiro_neve: c => pinheiro(c, true),
  pedra: c => pedra(c, 0x9e9e9e, 3, 'musgo'), pedra_areia: c => pedra(c, 0xd4a868, 5),
  pedra_neve: c => pedra(c, 0x90a4ae, 9, 'neve'), pedra_escura: c => pedra(c, 0x5d4f55, 11),
  rocha_lava: c => pedra(c, 0x3e2c2c, 13, 'lava'),
  estalagmite, cristal: c => cristal(c, 0x80deea, 0xb388ff), cristal_fogo: c => cristal(c, 0xffab40, 0xff5252),
  cacto, vaso, caixote, arbusto: c => arbusto(c, 4), bloco_gelo: blocoGelo,
  coluna, estatua, muralha,
};

/** Variações visuais por tipo (escolhidas pelo id do obstáculo). */
export function texturaObstaculo(tipo: string, id: string): string {
  const n = Number(id.replace(/\D/g, '')) || 0;
  if (tipo === 'arvore') return n % 2 ? 'ob_arvore2' : 'ob_arvore';
  return OBSTACULOS[tipo] ? `ob_${tipo}` : 'ob_pedra';
}

/** Cor dos pedaços quando o obstáculo quebra. */
export const COR_PEDACOS: Record<string, number> = {
  caixote: 0xa1693a, arbusto: 0x7cb342, vaso: 0xc9773e, cristal: 0x80deea, cristal_fogo: 0xffab40, bloco_gelo: 0xb3e5fc,
};

// ------------------------------------------------------------------ decoração (32x32)
const DECORACAO: Record<string, (ctx: Ctx) => void> = {
  grama: c => {
    c.strokeStyle = '#2e7d32'; c.lineWidth = 2.5;
    for (const [x, dx] of [[10, -4], [15, 0], [20, 4], [13, -2], [18, 3]]) { c.beginPath(); c.moveTo(x, 28); c.quadraticCurveTo(x, 18, x + dx, 10); c.stroke(); }
  },
  grama_seca: c => {
    c.strokeStyle = '#a1887f'; c.lineWidth = 2;
    for (const [x, dx] of [[10, -5], [15, 1], [20, 5]]) { c.beginPath(); c.moveTo(x, 28); c.quadraticCurveTo(x, 20, x + dx, 12); c.stroke(); }
  },
  flor: c => {
    c.strokeStyle = '#2e7d32'; c.lineWidth = 2; c.beginPath(); c.moveTo(16, 30); c.lineTo(16, 16); c.stroke();
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; circ(c, 16 + Math.cos(a) * 5, 12 + Math.sin(a) * 5, 4, '#ffffff'); }
    circ(c, 16, 12, 3, '#ffd54f');
  },
  pedrinha: c => { circ(c, 12, 22, 5, 'rgba(0,0,0,0.25)'); circ(c, 12, 20, 5, '#bdbdbd'); circ(c, 21, 24, 3.5, '#9e9e9e'); circ(c, 11, 19, 2, 'rgba(255,255,255,0.5)'); },
  brilho: c => {
    c.fillStyle = 'rgba(255,255,255,0.9)';
    poli(c, [[16, 4], [19, 13], [28, 16], [19, 19], [16, 28], [13, 19], [4, 16], [13, 13]], '#ffffff');
  },
  cogumelo: c => {
    c.fillStyle = '#d7ccc8'; c.fillRect(13, 18, 6, 10);
    c.beginPath(); c.arc(16, 19, 9, Math.PI, 0); c.closePath(); c.fillStyle = '#7e57c2'; c.fill(); c.strokeStyle = CONTORNO; c.lineWidth = 1.5; c.stroke();
    circ(c, 12, 15, 1.8, '#b2ebf2'); circ(c, 19, 14, 1.5, '#b2ebf2');
  },
  osso: c => {
    c.strokeStyle = '#f5f5f5'; c.lineWidth = 4; c.beginPath(); c.moveTo(8, 22); c.lineTo(24, 12); c.stroke();
    for (const [x, y] of [[7, 20], [9, 24], [23, 10], [25, 14]]) circ(c, x, y, 3, '#f5f5f5');
  },
  floco: c => {
    c.strokeStyle = '#ffffff'; c.lineWidth = 2;
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; c.beginPath(); c.moveTo(16 + Math.cos(a) * 10, 16 + Math.sin(a) * 10); c.lineTo(16 - Math.cos(a) * 10, 16 - Math.sin(a) * 10); c.stroke(); }
  },
  brasa: c => {
    const g = c.createRadialGradient(16, 16, 1, 16, 16, 12);
    g.addColorStop(0, '#ffecb3'); g.addColorStop(0.4, '#ff9100'); g.addColorStop(1, 'rgba(255,61,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 32, 32);
  },
};

export function texturaDecoracao(nome: string) { return DECORACAO[nome] ? `dec_${nome}` : 'dec_pedrinha'; }

// ------------------------------------------------------------------ chão
/** Chão orgânico (manchas e pontinhos) em 256x256, que se repete sem emendas aparentes. */
export function texturaChao(scene: Phaser.Scene, key: string, cor: number, cor2: number, ladrilho: boolean) {
  canvas(scene, key, 256, 256, ctx => {
    const rng = mulberry32(cor ^ cor2);
    ctx.fillStyle = hex(cor);
    ctx.fillRect(0, 0, 256, 256);
    const mancha = (x: number, y: number, r: number, c: string) => {
      for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) circ(ctx, x + dx, y + dy, r, c);
    };
    for (let i = 0; i < 14; i++) mancha(rng() * 256, rng() * 256, 18 + rng() * 36, `${hex(cor2)}88`);
    for (let i = 0; i < 70; i++) mancha(rng() * 256, rng() * 256, 1.5 + rng() * 2.5, rng() < 0.5 ? tom(cor, 0.18) : tom(cor, -0.15));
    if (ladrilho) {
      ctx.strokeStyle = tom(cor, -0.22); ctx.lineWidth = 2;
      for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
      }
      ctx.strokeStyle = tom(cor, 0.12); ctx.lineWidth = 1;
      for (let i = 2; i <= 256; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
      }
    }
  });
}

// ------------------------------------------------------------------ geração
export function gerarTexturas(scene: Phaser.Scene) {
  for (const [nome, f] of Object.entries(OBSTACULOS)) canvas(scene, `ob_${nome}`, OBST_W, OBST_H, f);
  for (const [nome, f] of Object.entries(DECORACAO)) canvas(scene, `dec_${nome}`, 32, 32, f);
  // partículas
  canvas(scene, 'faisca', 32, 32, ctx => {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
  });
  canvas(scene, 'estrela', 32, 32, ctx => poli(ctx, [[16, 1], [20, 12], [31, 16], [20, 20], [16, 31], [12, 20], [1, 16], [12, 12]], '#ffffff'));
  canvas(scene, 'nuvem', 160, 90, ctx => {
    for (const [x, y, r] of [[40, 55, 30], [75, 40, 38], [115, 52, 32], [60, 62, 26], [100, 64, 26]] as [number, number, number][]) {
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(200,200,215,0.9)');
      circ(ctx, x, y, r, g);
    }
  });
  canvas(scene, 'quadrado', 12, 12, ctx => { ctx.fillStyle = '#ffffff'; ctx.fillRect(1, 1, 10, 10); });
  canvas(scene, 'orbe', 64, 64, ctx => {
    const halo = ctx.createRadialGradient(32, 32, 6, 32, 32, 32);
    halo.addColorStop(0, 'rgba(255,224,102,0.9)'); halo.addColorStop(1, 'rgba(255,160,0,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, 64, 64);
    const g = ctx.createRadialGradient(27, 26, 2, 32, 32, 16);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#ffe066'); g.addColorStop(1, '#ff8f00');
    circ(ctx, 32, 32, 15, g, 'rgba(120,60,0,0.6)', 2);
    poli(ctx, [[35, 20], [26, 34], [32, 34], [28, 45], [38, 30], [32, 30]], '#ffffff');
  });
  canvas(scene, 'corte', 64, 64, ctx => {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(20, 32, 28, -1.1, 1.1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(16, 32, 28, -0.9, 0.9); ctx.stroke();
  });
}
