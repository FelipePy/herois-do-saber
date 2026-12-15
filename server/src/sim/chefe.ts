import { RAIO_JOGADOR, TEMAS, type MonsterDef, type PowerDef } from '@rpg/shared';
import { MonsterState } from '../schema';
import type { PlayerData, Sim } from './Sim';
import { causarDano, criarProjetil } from './combate';
import { spawnMonstro, type MonsterData } from './monstros';
import { dist, normalizar, resolverColisao } from './world';

const RAIO_CHEFE = 52;

/** Vida do chefão: cresce com o nível da fase (1..5) e com o número de jogadores na partida. */
export function vidaChefe(nivel: number, jogadores: number): number {
  const porJogador = 220 + 170 * (nivel - 1); // 220 · 560 · 900
  return Math.round(200 + porJogador * Math.max(1, jogadores));
}

const tiro = (cor: number, vel: number, raio: number, alcance: number): PowerDef =>
  ({ nome: 'tiro do chefão', icone: '', kind: 'projetil', cor, recarga: 0, vel, raio, alcance });

export function criarChefe(sim: Sim, jogadores: number): MonsterData {
  const tema = TEMAS[sim.state.tema];
  const nivel = sim.nivel;
  const def: MonsterDef = {
    id: 'chefe', nome: tema.chefe.nome, icone: '👑', sprite: tema.chefe.sprite, tint: tema.chefe.tint,
    vida: vidaChefe(nivel, jogadores), dano: 14 * (1 + 0.4 * (nivel - 1)), vel: 72, raio: RAIO_CHEFE,
    alcance: 0, recarga: 1.3, moedas: 0, chanceItem: 0, peso: 0,
  };
  const s = new MonsterState();
  s.id = sim.id('chefe');
  s.tipo = 'chefe';
  s.icone = '👑';
  s.sprite = def.sprite;
  s.tint = def.tint;
  s.chefe = true;
  s.x = sim.state.mapaW / 2; s.y = sim.state.mapaH / 2;
  s.raio = RAIO_CHEFE;
  s.vidaMax = s.vida = def.vida;
  const m: MonsterData = {
    s, def, dano: def.dano, spawnX: s.x, spawnY: s.y, alvoX: s.x, alvoY: s.y,
    proxVagar: 0, proxAtaque: sim.agora + 2, aggro: true, t: { lento: 0, congelado: 0, preso: 0 },
    chefe: { ajuda: new Map(), proxRajada: sim.agora + 3, proxLeque: sim.agora + 4.5, proxInvocar: sim.agora + 8, cor: tema.chefe.cor },
  };
  sim.state.monsters.set(s.id, s);
  sim.monsters.set(s.id, m);
  return m;
}

export function atualizarChefe(sim: Sim, m: MonsterData, dt: number) {
  const c = m.chefe!;
  const a = sim.agora;
  const s = m.s;
  const nivel = sim.nivel;
  const furioso = s.vida < s.vidaMax * 0.35;
  const alvos = [...sim.players.values()].filter(p => p.s.vivo && !sim.protegido(p) && a >= p.t.invis);

  let alvo: PlayerData | null = null, melhor = Infinity;
  for (const p of alvos) {
    const d = dist(s.x, s.y, p.s.x, p.s.y);
    if (d < melhor) { melhor = d; alvo = p; }
  }

  // anda atrás do herói mais próximo
  if (alvo && a >= m.t.congelado && a >= m.t.preso) {
    const alcance = s.raio + RAIO_JOGADOR + 14;
    if (melhor > alcance - 6) {
      const [dx, dy] = normalizar(alvo.s.x - s.x, alvo.s.y - s.y);
      const vel = m.def.vel * (furioso ? 1.35 : 1) * (a < m.t.lento ? 0.6 : 1);
      s.x += dx * vel * dt;
      s.y += dy * vel * dt;
      resolverColisao(s, s.raio, sim.obstaculos, sim.state.mapaW, sim.state.mapaH);
      s.x = Math.round(s.x * 10) / 10;
      s.y = Math.round(s.y * 10) / 10;
    }
  }
  if (a < m.t.congelado) return;

  // pancada: acerta todos os heróis em volta
  if (alvo && melhor <= s.raio + RAIO_JOGADOR + 40 && a >= m.proxAtaque) {
    m.proxAtaque = a + (furioso ? 1.0 : 1.4);
    const r = s.raio + 70;
    sim.fx.push({ t: 'pancada', x: s.x, y: s.y, r, cor: c.cor });
    for (const p of alvos) {
      if (dist(s.x, s.y, p.s.x, p.s.y) <= r + RAIO_JOGADOR) {
        causarDano(sim, { kind: 'p', id: p.s.id, x: p.s.x, y: p.s.y, raio: RAIO_JOGADOR, p }, m.dano, s.id);
      }
    }
  }

  // rajada em círculo
  if (a >= c.proxRajada) {
    c.proxRajada = a + (furioso ? 2.6 : 3.8);
    const n = 10 + Math.round(nivel);
    const giro = sim.rng() * Math.PI;
    const def = tiro(c.cor, 240, 13, 620);
    for (let i = 0; i < n; i++) {
      const ang = giro + (i / n) * Math.PI * 2;
      criarProjetil(sim, s.x, s.y, Math.cos(ang), Math.sin(ang), def, m.dano * 0.6, s.id, true);
    }
  }

  // leque mirado em um herói qualquer por perto
  if (a >= c.proxLeque) {
    c.proxLeque = a + (furioso ? 1.6 : 2.4);
    const perto = alvos.filter(p => dist(s.x, s.y, p.s.x, p.s.y) < 700);
    if (perto.length) {
      const p = perto[Math.floor(sim.rng() * perto.length)];
      const base = Math.atan2(p.s.y - s.y, p.s.x - s.x);
      const def = tiro(c.cor, 340, 11, 720);
      for (const desvio of [-0.22, 0, 0.22]) {
        criarProjetil(sim, s.x, s.y, Math.cos(base + desvio), Math.sin(base + desvio), def, m.dano * 0.55, s.id, true);
      }
    }
  }

  // chama ajudantes
  if (a >= c.proxInvocar) {
    c.proxInvocar = a + 11;
    const lacaios = [...sim.monsters.values()].filter(x => x.lacaio).length;
    const max = 2 + Math.ceil(sim.players.size / 2);
    for (let i = 0; i < 2 && lacaios + i < max; i++) spawnMonstro(sim, 0, s);
  }
}
