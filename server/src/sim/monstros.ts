import { RAIO_JOGADOR, TEMAS, type MonsterDef, type PowerDef } from '@rpg/shared';
import { MonsterState } from '../schema';
import type { Sim } from './Sim';
import { causarDano, criarProjetil } from './combate';
import { dist, normalizar, pontoLivre, resolverColisao } from './world';

export interface MonsterData {
  s: MonsterState;
  def: MonsterDef;
  dano: number;
  spawnX: number; spawnY: number;
  alvoX: number; alvoY: number;
  proxVagar: number;
  proxAtaque: number;
  aggro: boolean;
  ultimoAtacante?: string;
  t: { lento: number; congelado: number; preso: number };
  /** presente só no chefão */
  chefe?: { ajuda: Map<string, number>; proxRajada: number; proxLeque: number; proxInvocar: number; cor: number };
  /** monstro invocado pelo chefão */
  lacaio?: boolean;
}

const AGGRO = 320;
const DESISTE = 650;

export function limiteMonstros(sim: Sim) {
  return Math.min(60, 16 + 4 * sim.players.size);
}

function sortearDef(sim: Sim): MonsterDef {
  const lista = TEMAS[sim.state.tema].monstros;
  const total = lista.reduce((t, m) => t + m.peso, 0);
  let r = sim.rng() * total;
  for (const m of lista) if ((r -= m.peso) < 0) return m;
  return lista[0];
}

export function spawnMonstro(sim: Sim, distMinJogadores: number, perto?: { x: number; y: number }) {
  const def = sortearDef(sim);
  const jogadores = [...sim.players.values()].map(p => p.s);
  const centro = { x: sim.state.mapaW / 2, y: sim.state.mapaH / 2 };
  const pos = perto
    ? { x: perto.x + (sim.rng() - 0.5) * 160, y: perto.y + (sim.rng() - 0.5) * 160 }
    : pontoLivre(sim.rng, sim.state.mapaW, sim.state.mapaH, sim.obstaculos, def.raio, [centro, ...jogadores], distMinJogadores);
  if (perto) resolverColisao(pos, def.raio, sim.obstaculos, sim.state.mapaW, sim.state.mapaH);
  const nivel = sim.nivel;
  const escala = 1 + 0.5 * (nivel - 1);
  const s = new MonsterState();
  s.id = sim.id('m');
  s.tipo = def.id;
  s.icone = def.icone;
  s.sprite = def.sprite;
  s.tint = def.tint;
  s.x = Math.round(pos.x); s.y = Math.round(pos.y);
  s.raio = def.raio;
  s.vidaMax = s.vida = Math.round(def.vida * escala);
  sim.state.monsters.set(s.id, s);
  sim.monsters.set(s.id, {
    s, def, dano: def.dano * (1 + 0.35 * (nivel - 1)), spawnX: s.x, spawnY: s.y, alvoX: s.x, alvoY: s.y,
    proxVagar: 0, proxAtaque: 0, aggro: !!perto, t: { lento: 0, congelado: 0, preso: 0 }, lacaio: !!perto,
  });
}

export function spawnInicial(sim: Sim) {
  const n = limiteMonstros(sim);
  for (let i = 0; i < n; i++) spawnMonstro(sim, 380);
  sim.proxSpawn = sim.agora + 1;
}

export function matarMonstro(sim: Sim, m: MonsterData) {
  sim.monsters.delete(m.s.id);
  sim.state.monsters.delete(m.s.id);
  sim.fx.push({ t: 'queda', x: m.s.x, y: m.s.y });
  if (m.chefe) { sim.chefeDerrotado(m); return; }
  const killer = m.ultimoAtacante ? sim.players.get(m.ultimoAtacante) : undefined;
  const nivel = sim.nivel;
  if (killer) {
    killer.s.monstros++;
    killer.s.moedas += Math.round(m.def.moedas * nivel) + Math.floor(sim.rng() * 2);
  }
  if (!m.lacaio && sim.rng() < m.def.chanceItem * sim.config.chanceDrop) sim.soltarLoot(m.s.x, m.s.y, sim.novoItem(), killer?.s.id ?? '');
  else if (!m.lacaio && sim.rng() < 0.02 * sim.config.chanceDrop) sim.soltarPoder(m.s.x, m.s.y, sim.sortearPoder(killer), killer?.s.id ?? '');
}

const projMonstro = (cor: number, alcance: number): PowerDef => ({ nome: 'tiro', icone: '', kind: 'projetil', cor, recarga: 0, vel: 300, raio: 9, alcance });

export function atualizarMonstros(sim: Sim, dt: number) {
  const a = sim.agora;
  const jogadores = [...sim.players.values()].filter(p => p.s.vivo && !sim.protegido(p) && a >= p.t.invis);

  for (const m of sim.monsters.values()) {
    if (m.chefe || a < m.t.congelado) continue;
    const s = m.s;
    let alvo: (typeof jogadores)[number] | null = null;
    let melhor = m.aggro ? DESISTE : AGGRO;
    for (const p of jogadores) {
      const d = dist(s.x, s.y, p.s.x, p.s.y);
      if (d < melhor) { melhor = d; alvo = p; }
    }
    m.aggro = !!alvo;
    const ranged = m.def.alcance > 60;
    let mx = 0, my = 0;
    if (alvo) {
      const d = melhor;
      const [dx, dy] = normalizar(alvo.s.x - s.x, alvo.s.y - s.y);
      const alcanceMelee = s.raio + RAIO_JOGADOR + 8;
      if (ranged) {
        if (d > m.def.alcance * 0.8) { mx = dx; my = dy; }
        else if (d < m.def.alcance * 0.4) { mx = -dx; my = -dy; }
        if (d <= m.def.alcance && a >= m.proxAtaque) {
          m.proxAtaque = a + m.def.recarga;
          criarProjetil(sim, s.x, s.y, dx, dy, projMonstro(0xff5577, m.def.alcance + 60), m.dano, s.id, true);
        }
      } else {
        if (d > alcanceMelee - 4) { mx = dx; my = dy; }
        if (d <= alcanceMelee && a >= m.proxAtaque) {
          m.proxAtaque = a + m.def.recarga;
          causarDano(sim, { kind: 'p', id: alvo.s.id, x: alvo.s.x, y: alvo.s.y, raio: RAIO_JOGADOR, p: alvo }, m.dano, s.id);
        }
      }
    } else {
      if (a >= m.proxVagar) {
        m.proxVagar = a + 2 + sim.rng() * 3;
        m.alvoX = m.spawnX + (sim.rng() - 0.5) * 300;
        m.alvoY = m.spawnY + (sim.rng() - 0.5) * 300;
      }
      if (dist(s.x, s.y, m.alvoX, m.alvoY) > 10) {
        const [dx, dy] = normalizar(m.alvoX - s.x, m.alvoY - s.y);
        mx = dx * 0.5; my = dy * 0.5;
      }
    }
    if (a < m.t.preso) { mx = 0; my = 0; }
    const vel = m.def.vel * (a < m.t.lento ? 0.5 : 1);
    s.x += mx * vel * dt;
    s.y += my * vel * dt;
    resolverColisao(s, s.raio, sim.obstaculos, sim.state.mapaW, sim.state.mapaH);
    s.x = Math.round(s.x * 10) / 10;
    s.y = Math.round(s.y * 10) / 10;
  }

  if (a >= sim.proxSpawn && !sim.state.emChefe) {
    sim.proxSpawn = a + 1;
    if (sim.monsters.size < limiteMonstros(sim)) spawnMonstro(sim, 450);
  }
}
