import { describe, expect, it } from 'vitest';
import {
  FASES_CASTELO, HAB_DO_TILE, NUM_FASES_CASTELO, NUM_FASES_TOTAL, SALA_H, SALA_W, TILE, chegamEm, explorar, faseSecretaDe, montarCastelo, mundoDe, quemToca, salaDoTile,
  type Grafo, type Habilidade, type NivelCastelo, type No,
} from '../src';

/** Nós dentro da sala do chefão (onde a luta começa). */
function nosDoChefe(nv: NivelCastelo, g: Grafo): string[] {
  const c = nv.fase.salaChefe;
  const x1 = c.cx * SALA_W + 3, x2 = (c.cx + 1) * SALA_W - 3, y1 = c.cy * SALA_H, y2 = (c.cy + 1) * SALA_H;
  return [...g.nos.entries()].filter(([, n]) => n.tx > x1 && n.tx < x2 && n.ty > y1 && n.ty <= y2).map(([k]) => k);
}

function blocos(nv: NivelCastelo, ch: string) {
  const lista: { tx: number; ty: number }[] = [];
  for (let ty = 0; ty < nv.h; ty++) for (let tx = 0; tx < nv.w; tx++) if (nv.grade[ty][tx] === ch) lista.push({ tx, ty });
  return lista;
}
function altares(nv: NivelCastelo) {
  const lista: { tx: number; ty: number; hab: Habilidade }[] = [];
  for (let ty = 0; ty < nv.h; ty++) for (let tx = 0; tx < nv.w; tx++) { const h = HAB_DO_TILE[nv.grade[ty][tx]]; if (h) lista.push({ tx, ty, hab: h }); }
  return lista;
}
const inicioDe = (nv: NivelCastelo): No => ({ tx: Math.floor(nv.inicio.x / TILE), ty: nv.inicio.y / TILE });

/** Habilidades que o time já tem ao começar cada fase (uma nova por fase). */
const HAB_INICIAL: Record<number, Habilidade[]> = { 1: [], 2: ['pulo'], 3: ['pulo', 'dash'], 4: ['pulo', 'dash', 'parede'] };
const HAB_NOVA: Record<number, Habilidade> = { 1: 'pulo', 2: 'dash', 3: 'parede', 4: 'pisao' };
const TODAS: Habilidade[] = ['pulo', 'dash', 'parede', 'pisao'];

/**
 * Joga a fase como um jogador faria: explora, pega as habilidades dos altares e aperta os botões que alcança, explora de novo…
 * A cada etapa confere que nenhum lugar alcançável é um beco sem saída. Devolve o último grafo.
 */
function jogar(nv: NivelCastelo, habIni: Habilidade[], objetivosExtras: (g: Grafo) => string[] = () => []) {
  const hab = new Set<Habilidade>(habIni);
  const portoes = new Set<string>();
  const alts = altares(nv), botoes = blocos(nv, 'u'), portais = blocos(nv, 'O');
  for (let etapa = 0; etapa < 8; etapa++) {
    const m = mundoDe(nv, { hab, portoes });
    const g = explorar(m, inicioDe(nv), hab);
    const pendentes = alts.filter(a => !hab.has(a.hab));
    const fechados = botoes.filter(b => !portoes.has(salaDoTile(b.tx, b.ty)));
    const objetivos = [
      // tocar num portal também é uma saída (descobre a fase secreta e volta para a lanterna, ou termina a fase secreta)
      ...nosDoChefe(nv, g), ...objetivosExtras(g), ...portais.flatMap(o => quemToca(g, o.tx, o.ty)),
      ...pendentes.flatMap(a => quemToca(g, a.tx, a.ty)), ...fechados.flatMap(b => quemToca(g, b.tx, b.ty)),
    ];
    const saem = chegamEm(g, objetivos);
    const presos = [...g.nos.keys()].filter(k => !saem.has(k));
    expect(presos, `fase ${nv.numero}, habilidades [${[...hab]}]: lugares sem saída (bloco x,linha do pé)`).toEqual([]);
    const novas = pendentes.filter(a => quemToca(g, a.tx, a.ty).length > 0);
    const apertados = fechados.filter(b => quemToca(g, b.tx, b.ty).length > 0);
    if (!novas.length && !apertados.length) return { g, hab, pendentes, fechados };
    for (const a of novas) hab.add(a.hab);
    for (const b of apertados) portoes.add(salaDoTile(b.tx, b.ty));
  }
  throw new Error('etapas demais');
}

describe('todas as fases do Castelo podem ser terminadas (com folga de posição e de tempo)', () => {
  for (let n = 1; n <= NUM_FASES_CASTELO; n++) {
    it(`fase ${n}: ${montarCastelo(n).fase.nome}`, () => {
      const nv = montarCastelo(n);
      const fim = jogar(nv, HAB_INICIAL[n]);
      expect(fim.pendentes.map(a => a.hab), `fase ${n}: altares que não dá para alcançar`).toEqual([]);
      expect(nosDoChefe(nv, fim.g).length, `fase ${n}: não dá para chegar ao chefão`).toBeGreaterThan(0);
    }, 300_000);
  }
});

describe('cada fase ensina uma habilidade nova e precisa dela', () => {
  for (let n = 1; n <= NUM_FASES_CASTELO; n++) {
    it(`fase ${n}: tem o altar de ${HAB_NOVA[n]} e sem ele não chega ao chefão`, () => {
      const nv = montarCastelo(n);
      expect(altares(nv).map(a => a.hab)).toEqual([HAB_NOVA[n]]);
      // mesmo com os portões abertos, sem a habilidade nova não dá
      const portoes = new Set(blocos(nv, 'u').map(b => salaDoTile(b.tx, b.ty)));
      const g = explorar(mundoDe(nv, { hab: new Set(HAB_INICIAL[n]), portoes }), inicioDe(nv), new Set(HAB_INICIAL[n]));
      expect(nosDoChefe(nv, g)).toEqual([]);
    }, 300_000);
  }
});

describe('fases secretas: escondidas nas fases normais e possíveis de terminar', () => {
  /** habilidades que o time certamente tem quando acha cada fase secreta (o portal fica antes do altar da fase) */
  const HAB_SECRETA = (n: number) => HAB_INICIAL[FASES_CASTELO[n - 1].secreta!.de];
  for (let n = NUM_FASES_CASTELO + 1; n <= NUM_FASES_TOTAL; n++) {
    const f = FASES_CASTELO[n - 1];
    it(`fase secreta ${n} (${f.nome}): o portal dela na fase ${f.secreta!.de} dá para achar sem habilidades novas`, () => {
      const de = montarCastelo(f.secreta!.de);
      expect(faseSecretaDe(f.secreta!.de)).toBe(n);
      const portais = blocos(de, 'O');
      expect(portais).toHaveLength(1);
      const fim = jogar(de, HAB_INICIAL[f.secreta!.de]);
      expect(quemToca(fim.g, portais[0].tx, portais[0].ty).length).toBeGreaterThan(0);
      // e fica escondido: atrás de parede/chão falso
      expect(blocos(de, 'F').length).toBeGreaterThan(0);
    }, 300_000);
    it(`fase secreta ${n} (${f.nome}): dá para chegar ao portal de saída`, () => {
      const nv = montarCastelo(n);
      const saida = blocos(nv, 'O');
      expect(saida).toHaveLength(1);
      const fim = jogar(nv, HAB_SECRETA(n));
      expect(quemToca(fim.g, saida[0].tx, saida[0].ty).length, `fase ${n}: portal de saída inalcançável`).toBeGreaterThan(0);
    }, 300_000);
  }
});

describe('segredos: voltar com habilidades novas abre tesouros nas fases antigas', () => {
  for (let n = 1; n <= NUM_FASES_TOTAL; n++) {
    it(`fase ${n}: com todas as habilidades, todo baú 💎 dá para pegar e voltar`, () => {
      const nv = montarCastelo(n);
      const baus = blocos(nv, 'E');
      expect(baus.length).toBeGreaterThan(0);
      const fim = jogar(nv, TODAS, g => baus.flatMap(b => quemToca(g, b.tx, b.ty)));
      for (const b of baus) expect(quemToca(fim.g, b.tx, b.ty).length, `fase ${n}: baú em ${b.tx},${b.ty} inalcançável`).toBeGreaterThan(0);
    }, 300_000);
  }

  it('nas fases 1 a 3 os baús ficam trancados até o time voltar com uma habilidade das fases seguintes', () => {
    for (let n = 1; n <= 3; n++) {
      const nv = montarCastelo(n);
      const hab = new Set<Habilidade>([...HAB_INICIAL[n], HAB_NOVA[n]]);
      const g = explorar(mundoDe(nv, { hab }), inicioDe(nv), hab);
      for (const b of blocos(nv, 'E')) expect(quemToca(g, b.tx, b.ty), `fase ${n}: baú em ${b.tx},${b.ty} já dá para pegar na 1ª vez`).toEqual([]);
    }
  }, 300_000);
});
