import { CINTO_MAX, RAIO_JOGADOR, SUPER_DANO_ARENA, SUPER_DANO_FASE, danoFinal, defObstaculo, PODERES, alcanceMira, type Elemento, type PowerDef, type StatusTipo } from '@rpg/shared';
import type { ObstacleState } from '../schema';
import { AreaState, ProjState } from '../schema';
import type { PlayerData, Sim } from './Sim';
import type { MonsterData } from './monstros';
import { matarMonstro } from './monstros';
import { colide, criarObstaculo, dist, dist2, normalizar, obstaculoEm, resolverColisao } from './world';

export interface ProjData {
  s: ProjState;
  vx: number; vy: number;
  restante: number;
  dano: number;
  dono: string;
  doMonstro: boolean;
  status?: { tipo: StatusTipo; dur: number };
  explode?: number;
  perfura: boolean;
  atingidos: Set<string>;
  corExpl: number;
  elemento?: Elemento;
}

export interface AreaData {
  s: AreaState;
  dono: string;
  dano: number;
  pulsos: number;
  intervalo: number;
  proximo: number;
  status?: { tipo: StatusTipo; dur: number };
  seguir: boolean;
  primeiro: boolean;
  elemento?: Elemento;
}

export type Alvo =
  | { kind: 'p'; id: string; x: number; y: number; raio: number; p: PlayerData }
  | { kind: 'm'; id: string; x: number; y: number; raio: number; m: MonsterData };

/** Alvos que um ataque pode atingir. */
export function alvosDe(sim: Sim, donoId: string, doMonstro: boolean, incluirInvisiveis = false): Alvo[] {
  const lista: Alvo[] = [];
  const pvp = sim.etapa === 'arena';
  for (const p of sim.players.values()) {
    if (!p.s.vivo || sim.protegido(p)) continue;
    if (!doMonstro && (!pvp || p.s.id === donoId)) continue;
    if (!incluirInvisiveis && sim.agora < p.t.invis) continue;
    lista.push({ kind: 'p', id: p.s.id, x: p.s.x, y: p.s.y, raio: RAIO_JOGADOR, p });
  }
  if (!doMonstro) {
    for (const m of sim.monsters.values()) lista.push({ kind: 'm', id: m.s.id, x: m.s.x, y: m.s.y, raio: m.s.raio, m });
  }
  return lista;
}

export function maisProximos(alvos: Alvo[], x: number, y: number, alcance: number, n = 1): Alvo[] {
  return alvos
    .map(a => ({ a, d: dist(x, y, a.x, a.y) - a.raio }))
    .filter(e => e.d <= alcance)
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map(e => e.a);
}

function aplicarStatusAlvo(sim: Sim, a: Alvo, st: { tipo: StatusTipo; dur: number }) {
  const t = a.kind === 'p' ? a.p.t : a.m.t;
  // jogadores sofrem menos controle; o chefão quase não é afetado
  const dur = a.kind === 'p' ? st.dur * 0.7 : a.m.chefe ? st.dur * 0.3 : st.dur;
  t[st.tipo] = Math.max(t[st.tipo], sim.agora + dur);
}

/** Aplica dano em um alvo. `atacanteId` pode ser jogador ou monstro (ou null para a zona). */
export function causarDano(sim: Sim, a: Alvo, valor: number, atacanteId: string | null) {
  const atacante = atacanteId ? sim.players.get(atacanteId) ?? null : null;
  if (a.kind === 'p') {
    const p = a.p;
    if (!p.s.vivo || sim.protegido(p) || sim.agora < p.t.invul) return;
    let v = valor;
    if (sim.agora < p.t.escudo) v *= 0.3;
    if (sim.agora < p.t.urso) v *= 0.67;
    v = Math.max(1, Math.round(v));
    p.s.vida -= v;
    sim.fx.push({ t: 'dano', x: p.s.x, y: p.s.y - 30, v });
    if (p.especiais.has('refletir') && atacanteId && atacanteId !== p.s.id) {
      const volta = Math.max(1, Math.round(v * 0.3));
      const m = sim.monsters.get(atacanteId);
      if (m) causarDano(sim, { kind: 'm', id: m.s.id, x: m.s.x, y: m.s.y, raio: m.s.raio, m }, volta, p.s.id);
      else if (atacante && atacante.s.vivo) {
        atacante.s.vida -= volta;
        sim.fx.push({ t: 'dano', x: atacante.s.x, y: atacante.s.y - 30, v: volta });
        if (atacante.s.vida <= 0) sim.derrotarJogador(atacante, p);
      }
    }
    if (atacante && atacante.especiais.has('roubaVida')) sim.curar(atacante, Math.max(1, Math.round(v * 0.1)));
    if (atacante && atacante !== p) carregarSuper(sim, atacante, v);
    if (p.s.vida <= 0) sim.derrotarJogador(p, atacante);
  } else {
    const m = a.m;
    if (!sim.monsters.has(m.s.id)) return;
    const v = Math.max(1, Math.round(valor));
    m.s.vida -= v;
    if (atacanteId && sim.players.has(atacanteId)) m.ultimoAtacante = atacanteId;
    m.aggro = true;
    sim.fx.push({ t: 'dano', x: m.s.x, y: m.s.y - m.s.raio - 8, v });
    if (atacante && atacante.especiais.has('roubaVida')) sim.curar(atacante, Math.max(1, Math.round(v * 0.1)));
    if (atacante) {
      carregarSuper(sim, atacante, v);
      if (m.chefe) m.chefe.ajuda.set(atacante.s.id, (m.chefe.ajuda.get(atacante.s.id) ?? 0) + v);
    }
    if (m.s.vida <= 0) matarMonstro(sim, m);
  }
}

/** Dano causado enche a barra do Superpoder (mais rápido na arena). */
export function carregarSuper(sim: Sim, p: PlayerData, dano: number) {
  const por = sim.etapa === 'arena' ? SUPER_DANO_ARENA : SUPER_DANO_FASE;
  sim.darCarga(p, dano / por);
}

// ------------------------------------------------------------------ obstáculos destrutíveis
/** Dano em obstáculo destrutível. Retorna true se ele quebrou. */
export function danificarObstaculo(sim: Sim, o: ObstacleState, valor: number, atacanteId: string, elemento?: Elemento): boolean {
  if (o.vida <= 0) return false;
  const def = defObstaculo(o.tipo);
  const v = Math.max(1, Math.round(valor * (elemento && def?.fraco === elemento ? 2.5 : 1)));
  o.vida = Math.max(0, o.vida - v);
  sim.fx.push({ t: 'obst', id: o.id, x: o.x, y: o.y });
  if (o.vida > 0) return false;
  const i = sim.state.obstaculos.indexOf(o);
  if (i >= 0) sim.state.obstaculos.splice(i, 1);
  sim.fx.push({ t: 'quebra', x: o.x, y: o.y, tipo: o.tipo });
  const p = sim.players.get(atacanteId);
  if (p) {
    const r = sim.rng();
    if (def?.tesouro || r < 0.5) {
      const qtd = Math.round((def?.tesouro ? 3 : 1 + sim.rng() * 2) * sim.nivel);
      p.s.moedas += qtd;
      sim.fx.push({ t: 'moedas', x: o.x, y: o.y - 20, v: qtd });
    } else if (r < 0.65 && p.s.pocoes < CINTO_MAX) {
      p.s.pocoes++;
      sim.fx.push({ t: 'levelup', x: o.x, y: o.y - 30, texto: '+1 🧪 Poção' });
    }
  }
  return true;
}

/** Dano em todos os destrutíveis dentro de um círculo. */
function danificarObstaculosEmArea(sim: Sim, x: number, y: number, raio: number, valor: number, atacanteId: string, elemento?: Elemento) {
  for (const o of [...sim.state.obstaculos]) {
    if (o.vida > 0 && dist(x, y, o.x, o.y) <= raio + o.r) danificarObstaculo(sim, o, valor, atacanteId, elemento);
  }
}

// ------------------------------------------------------------------ projéteis
export function criarProjetil(
  sim: Sim, x: number, y: number, dx: number, dy: number, def: PowerDef,
  dano: number, dono: string, doMonstro: boolean, perfura = false,
) {
  const s = new ProjState();
  s.id = sim.id('p');
  const vel = def.vel ?? 400;
  s.x = Math.round(x); s.y = Math.round(y);
  s.vx = Math.round(dx * vel); s.vy = Math.round(dy * vel);
  s.raio = def.raio ?? 8;
  s.cor = def.cor;
  s.icone = def.icone;
  s.inimigo = doMonstro;
  sim.state.projs.set(s.id, s);
  sim.projs.set(s.id, {
    s, vx: dx * vel, vy: dy * vel, restante: def.alcance ?? 400, dano, dono, doMonstro,
    status: def.status, explode: def.explode, perfura, atingidos: new Set(), corExpl: def.cor, elemento: def.elemento,
  });
}

function explodir(sim: Sim, pr: ProjData, x: number, y: number) {
  if (!pr.explode) return;
  sim.fx.push({ t: 'explosao', x, y, r: pr.explode, cor: pr.corExpl });
  if (!pr.doMonstro) danificarObstaculosEmArea(sim, x, y, pr.explode, pr.dano * 0.7, pr.dono, pr.elemento);
  for (const a of alvosDe(sim, pr.dono, pr.doMonstro)) {
    if (pr.atingidos.has(a.id)) continue;
    if (dist(x, y, a.x, a.y) <= pr.explode + a.raio) {
      causarDano(sim, a, pr.dano * 0.7, pr.dono);
      if (pr.status) aplicarStatusAlvo(sim, a, pr.status);
    }
  }
}

function removerProjetil(sim: Sim, id: string) {
  sim.projs.delete(id);
  sim.state.projs.delete(id);
}

export function atualizarProjeteis(sim: Sim, dt: number) {
  for (const [id, pr] of sim.projs) {
    const passo = Math.hypot(pr.vx, pr.vy) * dt;
    // sub-passos para não atravessar alvos pequenos
    const n = Math.max(1, Math.ceil(passo / 15));
    let fim = false;
    for (let i = 0; i < n && !fim; i++) {
      pr.s.x += (pr.vx * dt) / n;
      pr.s.y += (pr.vy * dt) / n;
      const o = obstaculoEm(pr.s.x, pr.s.y, pr.s.raio * 0.5, sim.obstaculos);
      if (o) {
        if (pr.explode) explodir(sim, pr, pr.s.x, pr.s.y);
        else if (!pr.doMonstro && o.vida > 0) danificarObstaculo(sim, o, pr.dano, pr.dono, pr.elemento);
        else sim.fx.push({ t: 'obst', id: o.id, x: pr.s.x, y: pr.s.y });
        fim = true;
        break;
      }
      for (const a of alvosDe(sim, pr.dono, pr.doMonstro, true)) {
        if (pr.atingidos.has(a.id)) continue;
        if (dist2(pr.s.x, pr.s.y, a.x, a.y) <= (pr.s.raio + a.raio) ** 2) {
          pr.atingidos.add(a.id);
          causarDano(sim, a, pr.dano, pr.dono);
          if (pr.status) aplicarStatusAlvo(sim, a, pr.status);
          if (pr.explode) explodir(sim, pr, pr.s.x, pr.s.y);
          if (!pr.perfura) { fim = true; break; }
        }
      }
    }
    pr.restante -= passo;
    if (!fim && pr.restante <= 0) { explodir(sim, pr, pr.s.x, pr.s.y); fim = true; }
    if (fim) removerProjetil(sim, id);
  }
}

// ------------------------------------------------------------------ áreas
function criarArea(sim: Sim, p: PlayerData, def: PowerDef, x: number, y: number, mult: number) {
  const s = new AreaState();
  s.id = sim.id('a');
  s.x = Math.round(x); s.y = Math.round(y);
  s.raio = def.raio ?? 120;
  s.icone = def.icone;
  s.cor = def.cor;
  s.dono = p.s.id;
  sim.state.areas.set(s.id, s);
  const pulsos = def.pulsos ?? 4;
  const intervalo = (def.duracao ?? 2) / pulsos;
  const seguir = (def.distancia ?? 0) === 0;
  sim.areas.set(s.id, {
    s, dono: p.s.id, dano: danoFinal(def.dano ?? 10, p.stats, p.classe.tipoDano, 0) * mult,
    pulsos, intervalo, proximo: sim.agora + (seguir ? 0 : 0.35), status: def.status, seguir, primeiro: true, elemento: def.elemento,
  });
}

export function atualizarAreas(sim: Sim) {
  for (const [id, a] of sim.areas) {
    const dono = sim.players.get(a.dono);
    if (a.seguir && dono) { a.s.x = Math.round(dono.s.x); a.s.y = Math.round(dono.s.y); }
    if (sim.agora < a.proximo) continue;
    if (a.pulsos <= 0 || (dono && !dono.s.vivo)) {
      sim.areas.delete(id);
      sim.state.areas.delete(id);
      continue;
    }
    a.pulsos--;
    a.proximo = sim.agora + a.intervalo;
    danificarObstaculosEmArea(sim, a.s.x, a.s.y, a.s.raio, a.dano, a.dono, a.elemento);
    for (const alvo of alvosDe(sim, a.dono, false)) {
      if (dist(a.s.x, a.s.y, alvo.x, alvo.y) <= a.s.raio + alvo.raio) {
        causarDano(sim, alvo, a.dano, a.dono);
        if (a.status && a.primeiro) aplicarStatusAlvo(sim, alvo, a.status);
      }
    }
    a.primeiro = false;
  }
}

// ------------------------------------------------------------------ ataques dos jogadores
function multDano(sim: Sim, p: PlayerData) {
  return sim.agora < p.t.urso ? 1.5 : 1;
}

/** Poder equipado no slot (pode ser um poder encontrado nas fases). */
export function poderDe(p: PlayerData, slot: 0 | 1 | 2): PowerDef {
  return PODERES[[p.s.pw0, p.s.pw1, p.s.pw2][slot]] ?? p.classe.poderes[slot];
}

function olharPara(p: PlayerData, dx: number, dy: number) {
  p.s.dirX = Math.round(dx * 100) / 100;
  p.s.dirY = Math.round(dy * 100) / 100;
}

export function ataqueBasico(sim: Sim, p: PlayerData) {
  if (!p.atacando) return;
  if (sim.agora < p.t.basico || sim.agora < p.t.congelado || sim.agora < p.t.invis) return;
  const def = p.classe.basico;
  const alcance = def.alcance ?? 300;
  const clones = sim.agora < p.t.clones;
  const dano = danoFinal(def.dano ?? 8, p.stats, p.classe.tipoDano, 0) * multDano(sim, p);
  const perfura = p.especiais.has('perfura') || alcance <= 100;
  const recarga = (def.recarga * (1 - p.stats.recarga)) / (clones ? 1.5 : 1);
  if (p.mira) {
    // mira manual: atira para onde o jogador apontou (os clones atiram junto, um pouco abertos)
    const base = Math.atan2(p.mira.y, p.mira.x);
    const angs = clones ? [base - 0.18, base, base + 0.18] : [base];
    for (const a of angs) criarProjetil(sim, p.s.x, p.s.y, Math.cos(a), Math.sin(a), def, dano, p.s.id, false, perfura);
    olharPara(p, p.mira.x, p.mira.y);
    p.t.basico = sim.agora + recarga;
    return;
  }
  const alvos = maisProximos(alvosDe(sim, p.s.id, false), p.s.x, p.s.y, alcance, clones ? 3 : 1);
  if (!alvos.length) {
    // sem inimigos por perto: ataca caixotes, vasos e cristais
    let melhor: ObstacleState | null = null, dMelhor = alcance * 0.8;
    for (const o of sim.state.obstaculos) {
      if (o.vida <= 0) continue;
      const d = dist(p.s.x, p.s.y, o.x, o.y) - o.r;
      if (d < dMelhor) { dMelhor = d; melhor = o; }
    }
    // nada por perto: atira para a frente
    const [dx, dy] = melhor ? normalizar(melhor.x - p.s.x, melhor.y - p.s.y) : normalizar(p.s.dirX || 1, p.s.dirY);
    criarProjetil(sim, p.s.x, p.s.y, dx, dy, def, dano, p.s.id, false, perfura);
    p.t.basico = sim.agora + recarga;
    return;
  }
  const lista = clones && alvos.length < 3 ? [alvos[0], alvos[0], alvos[0]].map((a, i) => alvos[i] ?? a) : alvos;
  lista.forEach((a, i) => {
    const ox = clones ? Math.cos((i / 3) * Math.PI * 2) * 30 : 0;
    const oy = clones ? Math.sin((i / 3) * Math.PI * 2) * 30 : 0;
    const [dx, dy] = normalizar(a.x - p.s.x - ox, a.y - p.s.y - oy);
    criarProjetil(sim, p.s.x + ox, p.s.y + oy, dx || p.s.dirX, dy || p.s.dirY, def, dano, p.s.id, false, perfura);
  });
  p.t.basico = sim.agora + recarga;
}

/** Direção de mira: alvo mais próximo no alcance, ou para onde o jogador está olhando. */
function mirar(sim: Sim, p: PlayerData, alcance: number): { dx: number; dy: number; alvo?: { x: number; y: number } } {
  const [a] = maisProximos(alvosDe(sim, p.s.id, false), p.s.x, p.s.y, alcance + 60);
  if (a) {
    const [dx, dy] = normalizar(a.x - p.s.x, a.y - p.s.y);
    return { dx, dy, alvo: a };
  }
  const [dx, dy] = normalizar(p.s.dirX, p.s.dirY);
  return { dx: dx || 1, dy };
}

export type Mira = { dx: number; dy: number; dist: number };

/** Mira manual (direção + fração do alcance) ou automática quando não vem mira. */
export function usarPoder(sim: Sim, p: PlayerData, slot: 0 | 1 | 2, miraBruta?: Mira) {
  if (sim.etapa !== 'fase' && sim.etapa !== 'arena') return;
  if (!p.s.vivo || sim.protegido(p) || sim.agora < p.t.congelado || !p.s.conectado) return;
  if (slot < 2) {
    const chave = slot === 0 ? 'cd0' : 'cd1';
    if (sim.agora < p.t[chave]) return;
  } else if (p.s.superCarga < 3) {
    sim.aviso(p.s.id, sim.etapa === 'arena'
      ? 'Carregue o Superpoder pegando orbes ⚡ e acertando os rivais!'
      : 'Carregue o Superpoder acertando monstros ou respondendo perguntas ❓!');
    return;
  }
  const def = poderDe(p, slot);
  let mira: Mira | undefined;
  if (miraBruta && Number.isFinite(miraBruta.dx) && Number.isFinite(miraBruta.dy) && Math.hypot(miraBruta.dx, miraBruta.dy) > 0.01) {
    const [dx, dy] = normalizar(miraBruta.dx, miraBruta.dy);
    mira = { dx, dy, dist: Math.max(0, Math.min(1, Number.isFinite(miraBruta.dist) ? miraBruta.dist : 1)) };
    olharPara(p, dx, dy);
  }
  p.t.invis = 0;
  let mult = multDano(sim, p);
  if (slot === 2 && p.especiais.has('superForte')) mult *= 1.4;

  switch (def.kind) {
    case 'projetil': {
      const { dx, dy } = mira ?? mirar(sim, p, def.alcance ?? 400);
      let qtd = def.qtd ?? 1;
      let leque = def.leque ?? 0;
      if (slot === 0 && p.especiais.has('multi')) { qtd += 2; leque = Math.max(leque, 0.5) + 0.3; }
      const base = Math.atan2(dy, dx);
      const dano = danoFinal(def.dano ?? 10, p.stats, p.classe.tipoDano, 0) * mult;
      for (let i = 0; i < qtd; i++) {
        const ang = qtd === 1 ? base : base - leque / 2 + (leque * i) / (qtd - 1);
        criarProjetil(sim, p.s.x, p.s.y, Math.cos(ang), Math.sin(ang), def, dano, p.s.id, false, !!def.perfura);
      }
      break;
    }
    case 'area': {
      const d = def.distancia ?? 0;
      let x = p.s.x, y = p.s.y;
      if (d > 0 && mira) {
        const alc = alcanceMira(def);
        x += mira.dx * alc * mira.dist; y += mira.dy * alc * mira.dist;
        x = Math.max(0, Math.min(sim.state.mapaW, x)); y = Math.max(0, Math.min(sim.state.mapaH, y));
      } else if (d > 0) {
        const m = mirar(sim, p, d + (def.raio ?? 100));
        if (m.alvo) { x = m.alvo.x; y = m.alvo.y; } else { x += m.dx * d; y += m.dy * d; }
      }
      criarArea(sim, p, def, x, y, mult);
      break;
    }
    case 'dash': {
      const [dx0, dy0] = mira ? [mira.dx, mira.dy] : normalizar(p.s.dirX, p.s.dirY);
      const dx = dx0 || dy0 ? dx0 : 1, dy = dy0;
      const x1 = p.s.x, y1 = p.s.y;
      if (def.teleporte) {
        // o teleporte vai até onde o jogador mirou (no máximo a distância do poder)
        teleportar(sim, p, dx, dy, mira ? Math.max(50, (def.dist ?? 200) * mira.dist) : def.dist ?? 200);
        if (def.invul) p.t.invul = Math.max(p.t.invul, sim.agora + def.invul);
        sim.fx.push({ t: 'teleporte', x1, y1, x2: p.s.x, y2: p.s.y, cor: def.cor });
        break;
      }
      const atingidos = new Set<string>();
      const dano = def.dano ? danoFinal(def.dano, p.stats, p.classe.tipoDano, 0) * mult : 0;
      const passos = Math.ceil((def.dist ?? 200) / 10);
      for (let i = 0; i < passos; i++) {
        const nx = p.s.x + dx * 10, ny = p.s.y + dy * 10;
        if (def.quebra) {
          // a investida arrebenta o que é destrutível no caminho
          const o = obstaculoEm(nx, ny, RAIO_JOGADOR, sim.obstaculos);
          if (o && o.vida > 0) danificarObstaculo(sim, o, Math.max(dano, 20) * 3, p.s.id);
        }
        if (colide(nx, ny, RAIO_JOGADOR, sim.obstaculos) || nx < RAIO_JOGADOR || ny < RAIO_JOGADOR
          || nx > sim.state.mapaW - RAIO_JOGADOR || ny > sim.state.mapaH - RAIO_JOGADOR) break;
        p.s.x = nx; p.s.y = ny;
        if (!dano) continue;
        for (const a of alvosDe(sim, p.s.id, false)) {
          if (atingidos.has(a.id) || dist(p.s.x, p.s.y, a.x, a.y) > RAIO_JOGADOR + a.raio + 12) continue;
          atingidos.add(a.id);
          causarDano(sim, a, dano, p.s.id);
          if (def.empurra && !(a.kind === 'm' && a.m.chefe)) {
            const alvoPos = a.kind === 'p' ? a.p.s : a.m.s;
            alvoPos.x += dx * def.empurra;
            alvoPos.y += dy * def.empurra;
            resolverColisao(alvoPos, a.raio, sim.obstaculos, sim.state.mapaW, sim.state.mapaH);
          }
        }
      }
      if (def.invul) p.t.invul = Math.max(p.t.invul, sim.agora + def.invul);
      sim.fx.push({ t: 'dash', x1, y1, x2: p.s.x, y2: p.s.y, cor: def.cor });
      break;
    }
    case 'buff': {
      const b = def.buff!;
      p.t[b.tipo] = sim.agora + b.dur;
      if (b.tipo === 'urso') sim.curar(p, Math.round(p.s.vidaMax * 0.25));
      break;
    }
    case 'cura': {
      const v = (q: PlayerData) => Math.round(q.s.vidaMax * (def.cura ?? 0.3) * (sim.etapa === 'arena' ? 1 : 1));
      sim.curar(p, v(p));
      if (sim.etapa !== 'arena') {
        for (const q of sim.players.values()) {
          if (q === p || !q.s.vivo || dist(p.s.x, p.s.y, q.s.x, q.s.y) > (def.raio ?? 150)) continue;
          const antes = q.s.vida;
          sim.curar(q, v(q));
          sim.registrarAjudaChefe(p, q.s.vida - antes); // curar aliados também conta como ajudar no chefão
        }
      }
      sim.fx.push({ t: 'cura', x: p.s.x, y: p.s.y, r: def.raio ?? 150 });
      break;
    }
    case 'muralha': {
      const [dx0, dy0] = mira ? [mira.dx, mira.dy] : normalizar(p.s.dirX, p.s.dirY);
      const dx = dx0 || dy0 ? dx0 : 1, dy = dy0;
      const cx = p.s.x + dx * 95, cy = p.s.y + dy * 95;
      const px = -dy, py = dx;
      const criados: string[] = [];
      for (let i = -2; i <= 2; i++) {
        const o = criarObstaculo(cx + px * i * 44, cy + py * i * 44, 26, 'muralha', true);
        if (o.x < 0 || o.y < 0 || o.x > sim.state.mapaW || o.y > sim.state.mapaH) continue;
        sim.state.obstaculos.push(o);
        criados.push(o.id);
      }
      const fimEm = sim.agora + (def.duracao ?? 4);
      sim.muralhas.push({ ids: criados, fim: fimEm });
      break;
    }
  }

  if (slot === 2) p.s.superCarga = 0;
  else {
    const chave = slot === 0 ? 'cd0' : 'cd1';
    p.t[chave] = sim.agora + def.recarga * (1 - p.stats.recarga);
    if (slot === 1 && p.especiais.has('rapidez')) p.t.rapidez = sim.agora + 3;
  }
  sim.fx.push({ t: 'poder', x: p.s.x, y: p.s.y - 50, icone: def.icone, cor: def.cor });
}

/** Teleporte: salta até `distancia` na direção dada, atravessando obstáculos.
 *  Se o destino cair dentro de algo, recua até achar um lugar livre. */
export function teleportar(sim: Sim, p: PlayerData, dx: number, dy: number, distancia: number) {
  const { mapaW: w, mapaH: h } = sim.state;
  for (let d = distancia; d >= 0; d -= 8) {
    const x = Math.max(RAIO_JOGADOR, Math.min(w - RAIO_JOGADOR, p.s.x + dx * d));
    const y = Math.max(RAIO_JOGADOR, Math.min(h - RAIO_JOGADOR, p.s.y + dy * d));
    if (!colide(x, y, RAIO_JOGADOR, sim.obstaculos)) { p.s.x = x; p.s.y = y; return; }
  }
}
