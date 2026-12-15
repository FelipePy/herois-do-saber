import { describe, expect, it } from 'vitest';
import { FIS, FisicaHeroi, NUM_FASES_CASTELO, SALA_H, SALA_W, SOLIDOS, TILE, encostado, montarCastelo, tileEm, type ControleHeroi, type NivelCastelo } from '../src';

const n = montarCastelo();
const solido = (tx: number, ty: number) => SOLIDOS.has(tileEm(n, tx, ty));
const vazada = (tx: number, ty: number) => tileEm(n, tx, ty) === '-';
const espinho = (f: FisicaHeroi) => {
  const c = f.c;
  for (let ty = Math.floor((c.y - c.h) / TILE); ty <= Math.floor((c.y - 1) / TILE); ty++)
    for (let tx = Math.floor((c.x - c.w / 2) / TILE); tx <= Math.floor((c.x + c.w / 2) / TILE); tx++) if (tileEm(n, tx, ty) === '^') return true;
  return false;
};
/** posição em pixels a partir de (sala, bloco dentro da sala); y = pés em cima do bloco `ty` */
const pos = (cx: number, cy: number, tx: number, tyChao: number) => ({ x: (cx * SALA_W + tx) * TILE + TILE / 2, y: (cy * SALA_H + tyChao) * TILE });
const DT = 1 / 60;

/** Roda a física com um "piloto" que decide os controles a cada passo. */
function simular(f: FisicaHeroi, hab: string[], piloto: (f: FisicaHeroi, i: number) => ControleHeroi, passos: number, parar?: (f: FisicaHeroi) => boolean) {
  const h = new Set(hab);
  let tocouEspinho = false;
  for (let i = 0; i < passos; i++) {
    f.passo(DT, piloto(f, i), h, solido, vazada);
    if (espinho(f)) tocouEspinho = true;
    if (parar?.(f)) break;
  }
  return { tocouEspinho };
}

describe('física do herói', () => {
  it('pulo simples sobe ~4 blocos; segurar menos pula mais baixo', () => {
    const inicio = n.inicio;
    const alto = new FisicaHeroi(inicio.x, inicio.y);
    let minY = inicio.y;
    simular(alto, [], (f, i) => { if (i === 2) f.apertar('pular'); return { x: 0, y: 0, segurandoPulo: true }; }, 60, f => { minY = Math.min(minY, f.c.y); return false; });
    const altura = (inicio.y - minY) / TILE;
    expect(altura).toBeGreaterThan(3.8);
    expect(altura).toBeLessThan(5);
    const baixo = new FisicaHeroi(inicio.x, inicio.y);
    let minY2 = inicio.y;
    simular(baixo, [], (f, i) => { if (i === 2) f.apertar('pular'); return { x: 0, y: 0, segurandoPulo: i < 6 }; }, 60, f => { minY2 = Math.min(minY2, f.c.y); return false; });
    expect(inicio.y - minY2).toBeLessThan((inicio.y - minY) * 0.6);
  });
});

describe('o castelo dá para zerar', () => {
  // poço: tábua da direita (linha 17) até a saída para a ponte (borda na linha 12)
  const testePuloDuplo = (hab: string[]) => {
    const p = pos(2, 1, 29, 17);
    const f = new FisicaHeroi(p.x, p.y);
    let pulou2 = false;
    simular(f, hab, (fx, i) => {
      if (i === 5) fx.apertar('pular');
      if (!pulou2 && i > 5 && fx.c.vy > -80) { fx.apertar('pular'); pulou2 = true; }
      return { x: i > 5 ? 1 : 0, y: 0, segurandoPulo: true };
    }, 120);
    return f.c.y === pos(2, 1, 0, 12).y && f.c.x > pos(2, 1, 32, 0).x;
  };
  it('a saída do poço para a ponte precisa de Pulo Duplo', () => {
    expect(testePuloDuplo([])).toBe(false);
    expect(testePuloDuplo(['pulo'])).toBe(true);
  });

  const testeDash = (hab: string[]) => {
    const p = pos(3, 1, 10, 12);
    const f = new FisicaHeroi(p.x, p.y);
    let dashou = false;
    const r = simular(f, hab, (fx, i) => {
      const borda = fx.c.x > pos(3, 1, 13, 0).x + 8;
      if (borda && fx.chao && !dashou) { fx.apertar('pular'); }
      if (borda && !fx.chao && !dashou && fx.c.vy > -400) { fx.apertar('dash'); dashou = true; }
      return { x: 1, y: 0, segurandoPulo: true };
    }, 200, fx => fx.c.x > pos(3, 1, 22, 0).x && fx.chao);
    return !r.tocouEspinho && f.c.x > pos(3, 1, 21, 0).x;
  };

  const testeChamine = (hab: string[]) => {
    const p = pos(2, 1, 6, 14); // tábua embaixo da chaminé
    const f = new FisicaHeroi(p.x, p.y);
    let lado: 1 | -1 = -1;
    simular(f, hab, (fx, i) => {
      if (i === 3) fx.apertar('pular');
      if (!fx.chao && encostado(fx.c, lado, solido) && fx.c.vy > -250) { fx.apertar('pular'); lado = lado === 1 ? -1 : 1; }
      return { x: lado, y: 0, segurandoPulo: true };
    }, 60 * 20, fx => fx.c.y <= pos(2, 0, 0, 11).y && fx.chao);
    return f.c.y <= pos(2, 0, 0, 11).y;
  };

  it('sair da cripta de volta para o poço precisa de Pulo Duplo', () => {
    const tenta = (hab: string[]) => {
      const p = pos(2, 2, 19, 3); // tábua logo abaixo do buraco
      const f = new FisicaHeroi(p.x, p.y);
      const chaoPoco = pos(2, 1, 0, 20).y;
      let pulou2 = false;
      simular(f, hab, (fx, i) => {
        if (i === 3) fx.apertar('pular');
        if (!pulou2 && i > 3 && fx.c.vy > -100) { fx.apertar('pular'); pulou2 = true; }
        return { x: fx.c.y < chaoPoco - 4 ? -1 : 0, y: 0, segurandoPulo: true };
      }, 150);
      return f.c.y === pos(2, 1, 0, 20).y;
    };
    expect(tenta([])).toBe(false);
    expect(tenta(['pulo'])).toBe(true);
  });
});

describe('pulo alto no computador', () => {
  it('segurar só o pulo (mesmo atualizado um quadro depois do aperto) dá o pulo alto', () => {
    const inicio = montarCastelo().inicio;
    const f = new FisicaHeroi(inicio.x, inicio.y);
    let minY = inicio.y;
    // quadro 2: apertou; o "segurando" só chega no quadro seguinte (como acontecia no PC)
    simular(f, [], (fx, i) => { if (i === 2) fx.apertar('pular'); return { x: 0, y: 0, segurandoPulo: i >= 3 }; }, 60, fx => { minY = Math.min(minY, fx.c.y); return false; });
    expect((inicio.y - minY) / TILE).toBeGreaterThan(3.8);
  });
});

// ------------------------------------------------------------------ fases 2 e 3
function mundo(nv: NivelCastelo) {
  return {
    solido: (tx: number, ty: number) => SOLIDOS.has(tileEm(nv, tx, ty)),
    vazada: (tx: number, ty: number) => tileEm(nv, tx, ty) === '-',
    espinho: (f: FisicaHeroi) => {
      const c = f.c;
      for (let ty = Math.floor((c.y - c.h) / TILE); ty <= Math.floor((c.y - 1) / TILE); ty++)
        for (let tx = Math.floor((c.x - c.w / 2) / TILE); tx <= Math.floor((c.x + c.w / 2) / TILE); tx++) if (tileEm(nv, tx, ty) === '^') return true;
      return false;
    },
  };
}
const TODAS = new Set(['pulo', 'dash', 'parede']);
function rodar(nv: NivelCastelo, f: FisicaHeroi, piloto: (f: FisicaHeroi, i: number) => ControleHeroi, passos: number, parar: (f: FisicaHeroi) => boolean) {
  const m = mundo(nv);
  let espinho = false;
  for (let i = 0; i < passos; i++) {
    f.passo(DT, piloto(f, i), TODAS, m.solido, m.vazada);
    if (m.espinho(f)) espinho = true;
    if (parar(f)) return { ok: true, espinho };
  }
  return { ok: false, espinho };
}
/** sobe uma chaminé pulando de parede em parede e, lá em cima, vai para a borda (alvoX) */
function escalar(nv: NivelCastelo, x: number, y: number, lado0: 1 | -1, alvoY: number, alvoX: number) {
  const m = mundo(nv);
  const f = new FisicaHeroi(x, y);
  let lado = lado0;
  return rodar(nv, f, (fx, i) => {
    if (fx.chao && i > 2 && fx.c.y > alvoY) fx.apertar('pular');
    if (fx.c.y < alvoY - 4) return { x: Math.abs(alvoX - fx.c.x) > 8 ? Math.sign(alvoX - fx.c.x) : 0, y: 0, segurandoPulo: true };
    if (!fx.chao && encostado(fx.c, lado, m.solido) && fx.c.vy > -250) { fx.apertar('pular'); lado = lado === 1 ? -1 : 1; }
    return { x: lado, y: 0, segurandoPulo: true };
  }, 60 * 25, fx => fx.c.y <= alvoY && fx.chao).ok;
}

describe('fases novas do castelo', () => {
  it(`há ${NUM_FASES_CASTELO} fases, cada uma com início, chefão e bordas fechadas`, () => {
    expect(NUM_FASES_CASTELO).toBeGreaterThanOrEqual(3);
    for (let n = 1; n <= NUM_FASES_CASTELO; n++) {
      const nv = montarCastelo(n);
      expect(nv.coisas.filter(c => c.tipo === 'K')).toHaveLength(1);
      expect(SOLIDOS.has(tileEm(nv, Math.floor(nv.inicio.x / TILE), nv.inicio.y / TILE))).toBe(true);
      for (let x = 0; x < nv.w; x++) { expect(SOLIDOS.has(nv.grade[0][x])).toBe(true); expect(SOLIDOS.has(nv.grade[nv.h - 1][x])).toBe(true); }
      for (let y = 0; y < nv.h; y++) { expect(SOLIDOS.has(nv.grade[y][0])).toBe(true); expect(SOLIDOS.has(nv.grade[y][nv.w - 1])).toBe(true); }
    }
  });




  it('Torre: chaminé de parede até a sala do vento', () => {
    const nv = montarCastelo(3);
    const p = { x: 4 * TILE, y: (2 * SALA_H + 13) * TILE };
    expect(escalar(nv, p.x, p.y, -1, (1 * SALA_H + 11) * TILE, 4 * TILE)).toBe(true);
  });

  it('Torre: da sala do vento dá para chegar ao topo', () => {
    const nv = montarCastelo(3);
    const f = new FisicaHeroi(35.5 * TILE, (1 * SALA_H + 4) * TILE);
    let pulou2 = false;
    const r = rodar(nv, f, (fx, i) => {
      if (i === 2) fx.apertar('pular');
      if (!pulou2 && i > 2 && fx.c.vy > -100) { fx.apertar('pular'); pulou2 = true; }
      return { x: 0, y: 0, segurandoPulo: true };
    }, 120, fx => fx.chao && fx.c.y <= 20 * TILE);
    expect(r.ok).toBe(true);
  });
});

describe('dash e pisão', () => {
  // chão plano: tudo abaixo da linha 20 é sólido
  const chao = (_tx: number, ty: number) => ty >= 20;
  const nada = () => false;
  const parado = { x: 0, y: 0, segurandoPulo: false };
  const rodar = (f: FisicaHeroi, hab: string[], quadros: number, ctrl: (i: number) => typeof parado = () => parado) => {
    const h = new Set(hab);
    const eventos: string[] = [];
    for (let i = 0; i < quadros; i++) { f.passo(DT, ctrl(i), h, chao, nada); eventos.push(...f.eventos); }
    return eventos;
  };

  it('dash não é infinito: no chão tem recarga e no ar só 1 até pousar', () => {
    const f = new FisicaHeroi(320, 20 * TILE);
    rodar(f, ['dash'], 5);
    // apertando dash sem parar no chão: no máximo 1 a cada (dash + recarga)
    let dashes = 0;
    for (let i = 0; i < 60; i++) { f.apertar('dash'); dashes += rodar(f, ['dash'], 1).filter(e => e === 'dash').length; }
    expect(dashes).toBeLessThanOrEqual(Math.ceil(1 / (FIS.dashTempo + FIS.dashRecarga)) + 1);
    expect(dashes).toBeGreaterThanOrEqual(1);
    // no ar: pula, dá um dash, espera a recarga e tenta de novo — não sai
    rodar(f, ['dash'], 40);
    f.apertar('pular');
    rodar(f, ['dash'], 3, () => ({ ...parado, segurandoPulo: true }));
    f.apertar('dash');
    expect(rodar(f, ['dash'], 2).filter(e => e === 'dash')).toHaveLength(1);
    rodar(f, ['dash'], 4, () => ({ ...parado, segurandoPulo: true }));
    expect(f.chao).toBe(false);
    f.dashLivreEm = 0; // mesmo sem recarga: no ar só vale 1
    f.apertar('dash');
    expect(rodar(f, ['dash'], 2).filter(e => e === 'dash')).toHaveLength(0);
  });

  it('pisão: um toque para baixo no ar já desce com tudo (sem precisar de pular junto)', () => {
    const f = new FisicaHeroi(320, 20 * TILE);
    rodar(f, ['pisao'], 5);
    f.apertar('pular');
    rodar(f, ['pisao'], 15, () => ({ ...parado, segurandoPulo: true }));
    expect(f.chao).toBe(false);
    const ev = rodar(f, ['pisao'], 2, () => ({ ...parado, y: 1 }));
    expect(ev).toContain('pisao');
    expect(f.c.vy).toBe(FIS.pisao);
    const fim = rodar(f, ['pisao'], 60);
    expect(fim).toContain('impacto');
  });

  it('pisão não sai sem a habilidade, nem para quem já vinha segurando para baixo desde o chão', () => {
    const f = new FisicaHeroi(320, 20 * TILE);
    rodar(f, [], 5);
    f.apertar('pular');
    rodar(f, [], 15, () => ({ ...parado, segurandoPulo: true }));
    expect(rodar(f, [], 3, () => ({ ...parado, y: 1 }))).not.toContain('pisao');
    const g = new FisicaHeroi(320, 20 * TILE);
    rodar(g, ['pisao'], 5, () => ({ ...parado, y: 1 }));
    g.apertar('pular');
    expect(rodar(g, ['pisao'], 20, () => ({ ...parado, y: 1, segurandoPulo: true }))).not.toContain('pisao');
  });
});
