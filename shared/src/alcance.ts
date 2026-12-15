import { FisicaHeroi, MOVEL, PERIGOSOS, SOLIDOS, TILE, salaDoTile, tileEm, type ControleHeroi, type ExtrasFisica, type Habilidade, type NivelCastelo } from './plataforma';

/**
 * Verificador de fases: "joga" a fase com a física real do herói para provar que ela pode ser terminada.
 *
 * Cada nó é um lugar onde o herói fica em pé (bloco x, linha do pé). De cada nó testamos um conjunto de
 * manobras (andar, cair, descer da tábua, pular baixo/alto, pulo duplo, dash em várias direções, escalar parede)
 * e anotamos onde ele pousa sem tocar em espinhos.
 */

/** tx/ty = bloco do centro e linha do pé; x = posição exata onde pousou */
export interface No { tx: number; ty: number; x?: number }
export const chaveNo = (n: No) => `${n.tx},${n.ty}`;
const DT = 1 / 60;

interface Manobra { dir: 1 | -1; correr: number; pulo: 'nao' | 'curto' | 'alto'; duplo: number; dash: 'nao' | 'frente' | 'cima' | 'diagonal' | 'baixo'; dashEm: number; parede: boolean; descer: boolean; virar: number }

function manobras(hab: Set<string>): Manobra[] {
  const lista: Manobra[] = [];
  for (const dir of [1, -1] as const) {
    for (const correr of [0, 4, 12]) {
      lista.push({ dir, correr, pulo: 'nao', duplo: 0, dash: 'nao', dashEm: 0, parede: false, descer: false, virar: 0 });
      lista.push({ dir, correr, pulo: 'nao', duplo: 0, dash: 'nao', dashEm: 0, parede: false, descer: true, virar: 0 });
      for (const pulo of ['curto', 'alto'] as const) {
        for (const virar of [0, 18]) lista.push({ dir, correr, pulo, duplo: 0, dash: 'nao', dashEm: 0, parede: false, descer: false, virar });
        if (hab.has('pulo')) for (const duplo of [10, 20, 30]) lista.push({ dir, correr, pulo, duplo, dash: 'nao', dashEm: 0, parede: false, descer: false, virar: 0 });
        if (hab.has('dash')) {
          for (const dash of ['frente', 'cima', 'diagonal'] as const) {
            for (const dashEm of [8, 18, 28]) {
              // um recurso aéreo por manobra: combos longos (pulo duplo + dash) são difíceis demais para crianças
              lista.push({ dir, correr, pulo, duplo: 0, dash, dashEm, parede: false, descer: false, virar: 0 });
            }
          }
        }
        if (hab.has('parede')) lista.push({ dir, correr, pulo, duplo: 0, dash: 'nao', dashEm: 0, parede: true, descer: false, virar: 0 });
      }
      if (hab.has('dash')) lista.push({ dir, correr, pulo: 'nao', duplo: 0, dash: 'baixo', dashEm: 6, parede: false, descer: false, virar: 0 });
    }
  }
  return lista;
}

export interface Mundo { nivel: NivelCastelo; solido(tx: number, ty: number): boolean; vazada(tx: number, ty: number): boolean; extras: ExtrasFisica }
export interface OpcoesMundo {
  removidos?: Set<string>;
  /** habilidades do time: o Dash quebra cristal (k), o Pisão quebra chão rachado (r) */
  hab?: Set<string>;
  /** salas ("cx,cy") com o botão alcançável: os portões delas contam como abertos */
  portoes?: Set<string>;
}
/**
 * Mapa como o verificador enxerga:
 *  - paredes que quebram (x) contam como abertas; cristal (k) e chão rachado (r) só com a habilidade certa;
 *  - blocos que piscam (Y/N) contam como plataformas vazadas (dá para esperar a vez deles);
 *  - cada plataforma móvel vira tábuas vazadas no meio e nas duas pontas do caminho (dá para esperar e subir nela).
 */
export function mundoDe(nivel: NivelCastelo, opc: OpcoesMundo | Set<string> = {}): Mundo {
  const o: OpcoesMundo = opc instanceof Set ? { removidos: opc } : opc;
  const removidos = o.removidos ?? new Set<string>(), hab = o.hab ?? new Set<string>(), portoes = o.portoes ?? new Set<string>();
  const t = (tx: number, ty: number) => {
    const c = tileEm(nivel, tx, ty);
    if (c === 'x' || removidos.has(`${tx},${ty}`)) return ' ';
    if (c === 'k' && hab.has('dash')) return ' ';
    if (c === 'r' && hab.has('pisao')) return ' ';
    if (c === 'G' && portoes.has(salaDoTile(tx, ty))) return ' ';
    return c;
  };
  const trilhos = new Set<string>();
  for (const c of nivel.coisas) {
    if (c.tipo !== 'P' && c.tipo !== 'L') continue;
    for (const d of [-MOVEL.amplitude, 0, MOVEL.amplitude]) {
      const x0 = c.tx * TILE + TILE / 2 - MOVEL.largura / 2 + (c.tipo === 'P' ? d : 0), y = c.ty * TILE + (c.tipo === 'L' ? d : 0);
      const ty = Math.round(y / TILE);
      for (let tx = Math.floor(x0 / TILE); tx < Math.ceil((x0 + MOVEL.largura) / TILE); tx++) trilhos.add(`${tx},${ty}`);
    }
  }
  return {
    nivel,
    solido: (tx, ty) => SOLIDOS.has(t(tx, ty)),
    vazada: (tx, ty) => { const c = t(tx, ty); return c === '-' || c === 'Y' || c === 'N' || trilhos.has(`${tx},${ty}`); },
    extras: { tile: t },
  };
}

function tocaEspinho(m: Mundo, f: FisicaHeroi) {
  const c = f.c;
  for (let ty = Math.floor((c.y - c.h) / TILE); ty <= Math.floor((c.y - 1) / TILE); ty++)
    for (let tx = Math.floor((c.x - c.w / 2) / TILE); tx <= Math.floor((c.x + c.w / 2) / TILE); tx++) if (PERIGOSOS.has(tileEm(m.nivel, tx, ty))) return true;
  return false;
}

/** Simula uma manobra a partir de um nó. Devolve o nó de pouso (ou null) e os blocos tocados no caminho. */
function simular(m: Mundo, n: No, mb: Manobra, hab: Set<string>, tocados: Set<string>): No | null {
  const f = new FisicaHeroi(n.x ?? n.tx * TILE + TILE / 2, n.ty * TILE);
  let lado = mb.dir as 1 | -1, saiu = false;
  for (let i = 0; i < 260; i++) {
    let x: number = i < mb.correr ? mb.dir : mb.dir;
    let y = 0;
    if (mb.descer && i < 10) { y = 1; x = 0; }
    const tPulo = mb.correr;
    if (mb.pulo !== 'nao' && i === tPulo) f.apertar('pular');
    const segura = mb.pulo === 'alto' || (mb.pulo === 'curto' && i < tPulo + 5);
    if (mb.duplo && i === tPulo + mb.duplo) f.apertar('pular');
    if (mb.dash !== 'nao' && i === tPulo + mb.dashEm) f.apertar('dash');
    const dashando = mb.dash !== 'nao' && i >= tPulo + mb.dashEm && i < tPulo + mb.dashEm + 2;
    if (dashando) {
      if (mb.dash === 'cima') { x = 0; y = -1; }
      if (mb.dash === 'diagonal') { x = mb.dir; y = -1; }
      if (mb.dash === 'baixo') { x = 0; y = 1; }
    }
    if (mb.virar && i > tPulo + mb.virar) x = -mb.dir;
    if (mb.parede && !f.chao && i > tPulo + 2) {
      // escalar: encosta numa parede, pula dela e troca de lado
      const enc = (d: 1 | -1) => { const c = f.c; const tx = Math.floor((c.x + d * (c.w / 2 + 2)) / TILE); for (let ty = Math.floor((c.y - c.h + 4) / TILE); ty <= Math.floor((c.y - 4) / TILE); ty++) if (m.solido(tx, ty)) return true; return false; };
      if (enc(lado) && f.c.vy > -250) { f.apertar('pular'); lado = lado === 1 ? -1 : 1; }
      x = lado;
    }
    const ctrl: ControleHeroi = { x, y, segurandoPulo: segura || mb.parede };
    f.passo(DT, ctrl, hab, m.solido, m.vazada, m.extras);
    if (tocaEspinho(m, f)) return null;
    const tx = Math.floor(f.c.x / TILE);
    for (let ty = Math.floor((f.c.y - f.c.h) / TILE); ty <= Math.floor((f.c.y - 1) / TILE); ty++) tocados.add(`${tx},${ty}`);
    if (!f.chao) saiu = true;
    // pousou depois de sair do chão (ou parou andando)
    if (f.chao && (saiu || i > mb.correr + 40) && i > 3) {
      const destino = { tx: Math.floor(f.c.x / TILE), ty: Math.round(f.c.y / TILE), x: f.c.x };
      if (Math.abs(f.c.y - destino.ty * TILE) > 1) return null;
      // só vale pouso com chão de verdade embaixo dos pés
      let apoio = false;
      for (let tx = Math.floor((f.c.x - f.c.w / 2 + 0.5) / TILE); tx <= Math.floor((f.c.x + f.c.w / 2 - 0.5) / TILE); tx++) {
        if (m.solido(tx, destino.ty) || m.vazada(tx, destino.ty)) apoio = true;
      }
      if (!apoio) return null;
      return destino;
    }
  }
  return null;
}

export interface Grafo { nos: Map<string, No>; arestas: Map<string, Set<string>>; tocados: Map<string, Set<string>> }

/** Explora a fase a partir do início com as habilidades dadas. */
export function explorar(m: Mundo, inicio: No, hab: Set<Habilidade | string>): Grafo {
  const nos = new Map<string, No>(), arestas = new Map<string, Set<string>>(), tocados = new Map<string, Set<string>>();
  const fila: No[] = [inicio];
  nos.set(chaveNo(inicio), inicio);
  const lista = manobras(hab as Set<string>);
  while (fila.length) {
    const n = fila.shift()!;
    const k = chaveNo(n);
    const saida = new Set<string>(), toq = new Set<string>();
    for (const mb of lista) {
      const d = simular(m, n, mb, hab as Set<string>, toq);
      if (!d) continue;
      const kd = chaveNo(d);
      // tem que dar certo com folga: começando um pouco antes E um pouco depois, e apertando o 2º pulo/dash
      // um pouco antes E um pouco depois (nada de precisão de pixel ou de quadro — é um jogo para crianças)
      if (kd !== k && !folgado(m, n, mb, hab as Set<string>, d)) continue;
      saida.add(kd);
      if (!nos.has(kd)) { nos.set(kd, d); fila.push(d); }
    }
    arestas.set(k, saida);
    tocados.set(k, toq);
  }
  return { nos, arestas, tocados };
}

/** Variações de posição (±6px) e de tempo (±3 quadros no 2º pulo/dash): todas têm que chegar à mesma altura. */
function folgado(m: Mundo, n: No, mb: Manobra, hab: Set<string>, d: No): boolean {
  const x0 = n.x ?? n.tx * TILE + TILE / 2;
  const variantes: { n: No; mb: Manobra }[] = [{ n: { ...n, x: x0 - 6 }, mb }, { n: { ...n, x: x0 + 6 }, mb }];
  if (mb.duplo) for (const dd of [-3, 3]) variantes.push({ n, mb: { ...mb, duplo: mb.duplo + dd } });
  if (mb.dash !== 'nao' && mb.dashEm > 3) for (const dd of [-3, 3]) variantes.push({ n, mb: { ...mb, dashEm: mb.dashEm + dd } });
  return variantes.every(v => {
    const alt = simular(m, v.n, v.mb, hab, new Set());
    return !!alt && alt.ty === d.ty && Math.abs(alt.tx - d.tx) <= 3;
  });
}

/** Nós (alcançáveis) que tocam o bloco (tx, ty) em algum movimento a partir deles. */
export function quemToca(g: Grafo, tx: number, ty: number): string[] {
  const alvo = `${tx},${ty}`;
  return [...g.tocados.entries()].filter(([, t]) => t.has(alvo)).map(([k]) => k);
}

/** De quais nós alcançáveis dá para chegar a algum dos `alvos` (busca no grafo invertido). */
export function chegamEm(g: Grafo, alvos: string[]): Set<string> {
  const inv = new Map<string, string[]>();
  for (const [a, ds] of g.arestas) for (const d of ds) { if (!inv.has(d)) inv.set(d, []); inv.get(d)!.push(a); }
  const ok = new Set(alvos), fila = [...alvos];
  while (fila.length) {
    const k = fila.shift()!;
    for (const a of inv.get(k) ?? []) if (!ok.has(a)) { ok.add(a); fila.push(a); }
  }
  return ok;
}
