import { ARENA, MAPA, TEMAS, TEMA_ARENA, mulberry32, range, type ObstaculoDef, type Rng } from '@rpg/shared';
import { ObstacleState } from '../schema';

export interface Circulo { x: number; y: number; r: number }

export const dist2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) ** 2 + (ay - by) ** 2;
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt(dist2(ax, ay, bx, by));

export function normalizar(x: number, y: number): [number, number] {
  const l = Math.hypot(x, y);
  return l > 1e-6 ? [x / l, y / l] : [0, 0];
}

/** Empurra um círculo para fora dos obstáculos e para dentro do mapa. */
export type Obstaculos = Iterable<Circulo>;

export function resolverColisao(e: { x: number; y: number }, raio: number, obst: Obstaculos, w: number, h: number) {
  for (const o of obst) {
    const d = dist(e.x, e.y, o.x, o.y);
    const min = raio + o.r;
    if (d < min) {
      if (d < 0.01) { e.x += min; continue; }
      e.x = o.x + ((e.x - o.x) / d) * min;
      e.y = o.y + ((e.y - o.y) / d) * min;
    }
  }
  e.x = Math.max(raio, Math.min(w - raio, e.x));
  e.y = Math.max(raio, Math.min(h - raio, e.y));
}

export function colide(x: number, y: number, raio: number, obst: Obstaculos): boolean {
  for (const o of obst) if (dist2(x, y, o.x, o.y) < (raio + o.r) ** 2) return true;
  return false;
}

/** Primeiro obstáculo que encosta no círculo dado. */
export function obstaculoEm<T extends Circulo>(x: number, y: number, raio: number, obst: Iterable<T>): T | null {
  for (const o of obst) if (dist2(x, y, o.x, o.y) < (raio + o.r) ** 2) return o;
  return null;
}

let obstId = 0;
function criarObstaculo(x: number, y: number, r: number, tipo: string, temp = false, vida = 0) {
  const o = new ObstacleState();
  o.id = `o${++obstId}`;
  o.x = Math.round(x); o.y = Math.round(y); o.r = Math.round(r); o.tipo = tipo; o.temp = temp;
  o.vida = o.vidaMax = Math.round(vida);
  return o;
}

function sortearObstaculo(rng: Rng, lista: ObstaculoDef[]): ObstaculoDef {
  const total = lista.reduce((t, d) => t + d.peso, 0);
  let r = rng() * total;
  for (const d of lista) if ((r -= d.peso) < 0) return d;
  return lista[0];
}
export { criarObstaculo };

/** Gera obstáculos para uma fase (tema 0..4) ou arena (tema 5). `fase` escala a vida dos destrutíveis. */
export function gerarMapa(tema: number, seed: number, nivel = 1): { w: number; h: number; obstaculos: ObstacleState[] } {
  const rng = mulberry32(seed);
  const arena = tema >= TEMAS.length;
  const { w, h } = arena ? ARENA : MAPA;
  const defs = arena ? TEMA_ARENA.obstaculos : TEMAS[tema].obstaculos;
  const escala = 1 + 0.5 * (nivel - 1);
  const qtd = arena ? 16 : 48;
  const obst: ObstacleState[] = [];
  const cx = w / 2, cy = h / 2;
  let tentativas = 0;
  while (obst.length < qtd && tentativas++ < 2000) {
    const r = range(rng, 24, 44);
    const x = range(rng, r + 40, w - r - 40), y = range(rng, r + 40, h - r - 40);
    if (dist(x, y, cx, cy) < (arena ? 220 : 260)) continue;
    if (obst.some(o => dist(x, y, o.x, o.y) < o.r + r + 70)) continue;
    const d = sortearObstaculo(rng, defs);
    // destrutíveis são menores
    const raio = d.vida ? Math.min(r, 30) : r;
    obst.push(criarObstaculo(x, y, raio, d.tipo, false, d.vida ? d.vida * escala : 0));
  }
  return { w, h, obstaculos: obst };
}

/** Ponto livre aleatório, longe dos pontos dados. */
export function pontoLivre(rng: Rng, w: number, h: number, obst: Obstaculos, raio: number, longeDe: { x: number; y: number }[] = [], distMin = 0) {
  for (let i = 0; i < 200; i++) {
    const x = range(rng, raio + 30, w - raio - 30), y = range(rng, raio + 30, h - raio - 30);
    if (colide(x, y, raio + 6, obst)) continue;
    if (longeDe.some(p => dist(x, y, p.x, p.y) < distMin)) continue;
    return { x, y };
  }
  return { x: w / 2, y: h / 2 };
}
