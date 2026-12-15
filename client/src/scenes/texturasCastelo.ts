import Phaser from 'phaser';
import { mulberry32 } from '@rpg/shared';

/** Índices do tileset do castelo */
export const T = {
  pedraTopo: 0, pedra: 1, madeira: 2, vazada: 3, espinho: 4, pergunta: 5, usado: 6, quebra: 7, lava: 8, desmorona: 9,
  mola: 10, gelo: 11, rachado: 12, cristal: 13, portao: 14, piscaY: 15, piscaN: 16,
} as const;
const NUM_TILES = 17;

type Ctx = CanvasRenderingContext2D;

function canvas(scene: Phaser.Scene, key: string, w: number, h: number, desenhar: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h);
  if (!t) return;
  const ctx = t.getContext();
  desenhar(ctx);
  t.refresh();
}

function tijolos(ctx: Ctx, ox: number, base: string, junta: string, luz: string, seed: number) {
  const rng = mulberry32(seed);
  ctx.fillStyle = junta; ctx.fillRect(ox, 0, 32, 32);
  for (let linha = 0; linha < 4; linha++) {
    const desloc = linha % 2 ? -8 : 0;
    for (let c = -1; c < 3; c++) {
      const x = ox + desloc + c * 16 + 1, y = linha * 8 + 1;
      const x1 = Math.max(ox, x), x2 = Math.min(ox + 32, x + 14);
      if (x2 <= x1) continue;
      ctx.fillStyle = base; ctx.fillRect(x1, y, x2 - x1, 6);
      ctx.fillStyle = luz; ctx.fillRect(x1, y, x2 - x1, 1);
      if (rng() < 0.25) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x1 + 2, y + 3, 3, 2); }
    }
  }
}

export type TemaCastelo = 'castelo' | 'mina' | 'torre' | 'gelo';
interface Paleta { pedra: [string, string, string]; dentro: [string, string, string]; topo: string; topo2: string; fundo: [string, string, string]; quebra: string }
const PALETAS: Record<TemaCastelo, Paleta> = {
  castelo: { pedra: ['#5b4f7a', '#2a2140', '#7c6fa3'], dentro: ['#3f3559', '#211a33', '#52467a'], topo: '#4caf50', topo2: '#81c784', fundo: ['#2c2342', '#1b1530', '#352b50'], quebra: '#1a1030' },
  mina: { pedra: ['#4f6470', '#1f2a30', '#78909c'], dentro: ['#37474f', '#1c262b', '#546e7a'], topo: '#26c6da', topo2: '#b2ebf2', fundo: ['#22313a', '#141e24', '#2e4350'], quebra: '#0d1418' },
  torre: { pedra: ['#b8a98c', '#6d6250', '#ddd0b5'], dentro: ['#8f8270', '#5e5446', '#a89a82'], topo: '#f5f9ff', topo2: '#cfe3ff', fundo: ['#7f93b3', '#62769a', '#95a8c6'], quebra: '#3e3626' },
  gelo: { pedra: ['#6f8fb0', '#34506e', '#a6c4e0'], dentro: ['#4f6d8c', '#2c425a', '#6a8aab'], topo: '#ffffff', topo2: '#d6ecff', fundo: ['#3e5878', '#2a3f5a', '#4d6a8c'], quebra: '#18283a' },
};

export function gerarTexturasCastelo(scene: Phaser.Scene, tema: TemaCastelo = 'castelo') {
  const pal = PALETAS[tema];
  canvas(scene, `castelo_tiles_${tema}`, 32 * NUM_TILES, 32, ctx => {
    // 0 pedra com musgo/cristal/neve em cima
    tijolos(ctx, 0, pal.pedra[0], pal.pedra[1], pal.pedra[2], 1);
    ctx.fillStyle = pal.topo; ctx.fillRect(0, 0, 32, 4);
    ctx.fillStyle = pal.topo2;
    for (let x = 0; x < 32; x += 5) ctx.fillRect(x, 4, 2, 2 + (x % 3));
    // 1 pedra de dentro (mais escura)
    tijolos(ctx, 32, pal.dentro[0], pal.dentro[1], pal.dentro[2], 2);
    // 2 madeira
    ctx.fillStyle = '#4e2f1a'; ctx.fillRect(64, 0, 32, 32);
    ctx.fillStyle = '#8d5a33'; for (let y = 1; y < 32; y += 8) ctx.fillRect(65, y, 30, 6);
    ctx.fillStyle = '#b07a46'; for (let y = 1; y < 32; y += 8) ctx.fillRect(65, y, 30, 1);
    ctx.fillStyle = '#c9a227'; ctx.fillRect(67, 3, 2, 2); ctx.fillRect(91, 3, 2, 2); ctx.fillRect(67, 27, 2, 2); ctx.fillRect(91, 27, 2, 2);
    // 3 plataforma vazada (tábua fina com correntes)
    ctx.fillStyle = '#8d5a33'; ctx.fillRect(96, 0, 32, 8);
    ctx.fillStyle = '#b07a46'; ctx.fillRect(96, 0, 32, 2);
    ctx.fillStyle = '#4e2f1a'; ctx.fillRect(96, 7, 32, 2);
    ctx.fillStyle = 'rgba(180,180,200,0.6)'; ctx.fillRect(99, 9, 2, 6); ctx.fillRect(123, 9, 2, 6);
    // 4 espinhos
    for (let i = 0; i < 4; i++) {
      const x = 128 + i * 8;
      ctx.beginPath(); ctx.moveTo(x, 32); ctx.lineTo(x + 4, 12); ctx.lineTo(x + 8, 32); ctx.closePath();
      ctx.fillStyle = '#cfd8dc'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 4, 12); ctx.lineTo(x + 8, 32); ctx.lineTo(x + 5, 32); ctx.closePath();
      ctx.fillStyle = '#78909c'; ctx.fill();
    }
    ctx.fillStyle = '#b71c1c'; for (let i = 0; i < 4; i++) ctx.fillRect(128 + i * 8 + 3, 12, 2, 3);
    // 5 bloco de pergunta
    const bloco = (ox: number, cor: string, borda: string, texto: string) => {
      ctx.fillStyle = borda; ctx.fillRect(ox, 0, 32, 32);
      ctx.fillStyle = cor; ctx.fillRect(ox + 2, 2, 28, 28);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(ox + 2, 2, 28, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(ox + 2, 27, 28, 3);
      ctx.fillStyle = borda;
      for (const [x, y] of [[4, 4], [26, 4], [4, 26], [26, 26]]) ctx.fillRect(ox + x, y, 2, 2);
      if (texto) { ctx.fillStyle = '#fff8e1'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(texto, ox + 16, 17); }
    };
    bloco(160, '#ffb300', '#8d5a00', '?');
    // 6 bloco usado
    bloco(192, '#8d6e63', '#4e342e', '');
    // 7 parede que quebra (tijolos rachados)
    tijolos(ctx, 224, pal.pedra[0], pal.pedra[1], pal.pedra[2], 3);
    ctx.strokeStyle = pal.quebra; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(234, 2); ctx.lineTo(240, 12); ctx.lineTo(236, 20); ctx.lineTo(244, 30); ctx.moveTo(240, 12); ctx.lineTo(250, 14); ctx.stroke();
    // 8 lava
    const lava = ctx.createLinearGradient(0, 0, 0, 32);
    lava.addColorStop(0, '#ffeb3b'); lava.addColorStop(0.25, '#ff9100'); lava.addColorStop(1, '#bf360c');
    ctx.fillStyle = lava; ctx.fillRect(256, 6, 32, 26);
    ctx.fillStyle = '#ffe082';
    for (const [x, r] of [[262, 3], [275, 2], [283, 3]]) { ctx.beginPath(); ctx.arc(x, 14 + r, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ffeb3b'; ctx.beginPath(); ctx.moveTo(256, 8);
    for (let x = 256; x <= 288; x += 8) ctx.quadraticCurveTo(x + 4, 2, x + 8, 8);
    ctx.lineTo(288, 10); ctx.lineTo(256, 10); ctx.fill();
    // 9 tábua que desmorona (madeira rachada com pregos soltos)
    ctx.fillStyle = '#6d4c33'; ctx.fillRect(288, 0, 32, 14);
    ctx.fillStyle = '#a1887f'; ctx.fillRect(289, 1, 30, 4); ctx.fillRect(289, 7, 30, 4);
    ctx.strokeStyle = '#3e2723'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(298, 0); ctx.lineTo(302, 6); ctx.lineTo(299, 13); ctx.moveTo(310, 2); ctx.lineTo(307, 12); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(288, 14, 32, 3);
    // 10 mola (base de metal e mola vermelha)
    ctx.fillStyle = '#455a64'; ctx.fillRect(322, 24, 28, 8);
    ctx.fillStyle = '#90a4ae'; ctx.fillRect(322, 24, 28, 2);
    ctx.strokeStyle = '#e53935'; ctx.lineWidth = 3;
    ctx.beginPath(); for (let i = 0; i <= 4; i++) { ctx.lineTo(i % 2 ? 342 : 330, 22 - i * 3.5); } ctx.stroke();
    ctx.fillStyle = '#ffca28'; ctx.fillRect(323, 2, 26, 6);
    ctx.fillStyle = '#fff59d'; ctx.fillRect(323, 2, 26, 2);
    // 11 gelo (bloco azul claro e brilhante)
    ctx.fillStyle = '#4fc3f7'; ctx.fillRect(352, 0, 32, 32);
    ctx.fillStyle = '#b3e5fc'; ctx.fillRect(353, 1, 30, 30);
    ctx.fillStyle = '#e1f5fe'; ctx.fillRect(353, 1, 30, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(358, 10, 10, 2); ctx.fillRect(362, 14, 6, 2); ctx.fillRect(372, 20, 7, 2);
    // 12 chão rachado (pedra com uma rachadura grande e brilho laranja)
    tijolos(ctx, 384, pal.pedra[0], pal.pedra[1], pal.pedra[2], 4);
    ctx.fillStyle = pal.topo; ctx.fillRect(384, 0, 32, 3);
    ctx.strokeStyle = '#1b1b26'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(386, 4); ctx.lineTo(394, 12); ctx.lineTo(400, 8); ctx.lineTo(406, 18); ctx.lineTo(414, 14); ctx.moveTo(400, 8); ctx.lineTo(398, 26); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,171,64,0.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(394, 12); ctx.lineTo(400, 8); ctx.lineTo(406, 18); ctx.stroke();
    // 13 cristal (só o Dash quebra)
    ctx.fillStyle = '#4a148c'; ctx.fillRect(416, 0, 32, 32);
    for (const [x, y, w, h, cor] of [[418, 4, 10, 26, '#ce93d8'], [428, 1, 10, 30, '#e1bee7'], [438, 6, 9, 24, '#ba68c8']] as const) {
      ctx.fillStyle = cor; ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w, y + 6); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + 6); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(431, 6, 2, 14);
    // 14 portão (grade de ferro)
    ctx.fillStyle = '#263238'; ctx.fillRect(448, 0, 32, 32);
    ctx.fillStyle = '#90a4ae'; for (let x = 450; x < 480; x += 7) ctx.fillRect(x, 0, 3, 32);
    ctx.fillStyle = '#607d8b'; ctx.fillRect(448, 4, 32, 3); ctx.fillRect(448, 24, 32, 3);
    ctx.fillStyle = '#ffd54f'; ctx.fillRect(461, 12, 6, 8);
    // 15/16 blocos que piscam (rosa e verde)
    const pisca = (ox: number, cor: string, luz: string, sinal: string) => {
      ctx.fillStyle = cor; ctx.fillRect(ox, 0, 32, 32);
      ctx.fillStyle = luz; ctx.fillRect(ox + 3, 3, 26, 26);
      ctx.fillStyle = cor; ctx.fillRect(ox + 6, 6, 20, 20);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(sinal, ox + 16, 17);
    };
    pisca(480, '#ad1457', '#f48fb1', '●');
    pisca(512, '#2e7d32', '#a5d6a7', '■');
  });
  // plataforma móvel (3 blocos de largura)
  canvas(scene, 'castelo_movel', 96, 16, ctx => {
    ctx.fillStyle = '#37474f'; ctx.fillRect(0, 0, 96, 14);
    ctx.fillStyle = '#ffb300'; for (let x = 0; x < 96; x += 16) ctx.fillRect(x, 0, 8, 4);
    ctx.fillStyle = '#90a4ae'; ctx.fillRect(2, 5, 92, 6);
    ctx.fillStyle = '#263238'; for (const x of [10, 48, 86]) { ctx.beginPath(); ctx.arc(x, 8, 2, 0, Math.PI * 2); ctx.fill(); }
  });
  // portal (anel roxo em espiral)
  canvas(scene, 'castelo_portal', 64, 64, ctx => {
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = ['#7c4dff', '#b388ff', '#ea80fc'][i]; ctx.lineWidth = 5 - i;
      ctx.beginPath(); ctx.arc(32, 32, 26 - i * 7, i, Math.PI * 1.6 + i); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(234,128,252,0.35)'; ctx.beginPath(); ctx.arc(32, 32, 10, 0, Math.PI * 2); ctx.fill();
  });
  // botão de pressão
  canvas(scene, 'castelo_botao', 32, 12, ctx => {
    ctx.fillStyle = '#546e7a'; ctx.fillRect(0, 6, 32, 6);
    ctx.fillStyle = '#e53935'; ctx.fillRect(5, 0, 22, 7);
    ctx.fillStyle = '#ff8a80'; ctx.fillRect(5, 0, 22, 2);
  });
  // céu gelado com montanhas
  canvas(scene, 'gelo_ceu', 512, 512, ctx => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#0d1b3a'); g.addColorStop(0.6, '#2f4f80'); g.addColorStop(1, '#9ec5e8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
    const rng = mulberry32(31);
    for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + rng() * 0.5})`; ctx.fillRect(rng() * 512, rng() * 260, 2, 2); }
    ctx.fillStyle = '#c9dcf0';
    for (let x = -60; x < 560; x += 110) { ctx.beginPath(); ctx.moveTo(x, 512); ctx.lineTo(x + 70, 330 + rng() * 60); ctx.lineTo(x + 150, 512); ctx.fill(); }
  });

  // fundo: céu noturno com lua
  canvas(scene, 'castelo_ceu', 512, 512, ctx => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#120a26'); g.addColorStop(1, '#3b2466');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
    const rng = mulberry32(5);
    for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + rng() * 0.6})`; ctx.fillRect(rng() * 512, rng() * 512, 2, 2); }
  });
  canvas(scene, 'castelo_lua', 160, 160, ctx => {
    const halo = ctx.createRadialGradient(80, 80, 30, 80, 80, 80);
    halo.addColorStop(0, 'rgba(255,240,200,0.5)'); halo.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, 160, 160);
    ctx.beginPath(); ctx.arc(80, 80, 40, 0, Math.PI * 2); ctx.fillStyle = '#fff3d6'; ctx.fill();
    ctx.fillStyle = 'rgba(200,180,140,0.4)';
    for (const [x, y, r] of [[66, 70, 8], [92, 92, 6], [88, 64, 4]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  });
  // silhuetas de torres
  canvas(scene, 'castelo_torres', 512, 256, ctx => {
    ctx.fillStyle = '#1d1236';
    const rng = mulberry32(9);
    let x = 0;
    while (x < 512) {
      const w = 30 + rng() * 50, h = 80 + rng() * 150;
      ctx.fillRect(x, 256 - h, w, h);
      for (let a = 0; a < w; a += 10) ctx.fillRect(x + a, 256 - h - 8, 6, 8);
      if (rng() < 0.5) { ctx.beginPath(); ctx.moveTo(x - 4, 256 - h); ctx.lineTo(x + w / 2, 256 - h - 40); ctx.lineTo(x + w + 4, 256 - h); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,214,102,0.7)';
      for (let j = 0; j < 3; j++) if (rng() < 0.6) ctx.fillRect(x + 6 + rng() * (w - 14), 256 - h + 20 + rng() * (h - 40), 4, 7);
      ctx.fillStyle = '#1d1236';
      x += w + 4 + rng() * 30;
    }
  });
  // parede de fundo das salas
  canvas(scene, `castelo_fundo_${tema}`, 64, 64, ctx => {
    for (let i = 0; i < 4; i++) tijolos(ctx, 0, pal.fundo[0], pal.fundo[1], pal.fundo[2], 10 + i);
    const img = ctx.getImageData(0, 0, 32, 32);
    ctx.putImageData(img, 32, 0); ctx.putImageData(img, 0, 32); ctx.putImageData(img, 32, 32);
  });
  // fundo das minas: escuridão com cristais brilhando
  canvas(scene, 'mina_ceu', 512, 512, ctx => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#05080c'); g.addColorStop(1, '#10242c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
    const rng = mulberry32(21);
    for (let i = 0; i < 40; i++) {
      const x = rng() * 512, y = rng() * 512, r = 6 + rng() * 14;
      const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 2.5);
      const cor = rng() < 0.5 ? '77,208,225' : '179,136,255';
      halo.addColorStop(0, `rgba(${cor},0.35)`); halo.addColorStop(1, `rgba(${cor},0)`);
      ctx.fillStyle = halo; ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
      ctx.fillStyle = `rgba(${cor},0.8)`;
      ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.4, y); ctx.lineTo(x, y + r * 0.5); ctx.lineTo(x - r * 0.4, y); ctx.closePath(); ctx.fill();
    }
  });
  // céu da torre: dia com nuvens
  canvas(scene, 'torre_ceu', 512, 512, ctx => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#4f8fd6'); g.addColorStop(0.7, '#a9d3f5'); g.addColorStop(1, '#ffd9b3');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  });
  // serra giratória
  canvas(scene, 'castelo_serra', 48, 48, ctx => {
    ctx.fillStyle = '#90a4ae';
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, r = i % 2 ? 17 : 23;
      ctx.lineTo(24 + Math.cos(a) * r, 24 + Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#37474f'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#cfd8dc'; ctx.beginPath(); ctx.arc(24, 24, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b71c1c'; ctx.beginPath(); ctx.arc(24, 24, 5, 0, Math.PI * 2); ctx.fill();
  });
  // altar
  canvas(scene, 'castelo_altar', 56, 64, ctx => {
    ctx.fillStyle = '#6d5f96'; ctx.fillRect(10, 30, 36, 34);
    ctx.fillStyle = '#8f80bd'; ctx.fillRect(6, 26, 44, 8); ctx.fillRect(6, 58, 44, 6);
    ctx.fillStyle = '#4a3f6b'; for (let y = 38; y < 58; y += 8) ctx.fillRect(14, y, 28, 2);
    ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('✦', 28, 52);
  });
  // lanterna (checkpoint)
  canvas(scene, 'castelo_lanterna', 28, 48, ctx => {
    ctx.fillStyle = '#3e2723'; ctx.fillRect(12, 20, 4, 28);
    ctx.fillStyle = '#5d4037'; ctx.fillRect(4, 44, 20, 4);
    ctx.fillStyle = '#212121'; ctx.fillRect(5, 2, 18, 20);
    ctx.fillStyle = '#ffcc80'; ctx.fillRect(8, 5, 12, 14);
    ctx.fillStyle = '#212121'; ctx.fillRect(13, 5, 2, 14); ctx.fillRect(3, 0, 22, 3);
  });
}
