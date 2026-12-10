import { describe, it, expect } from 'vitest';
import { calcularStats, danoFinal, raridadeSorteada, gerarItem, pontuacaoItem, mulberry32, CLASSES, AFINIDADE } from '../src/index';
import type { ItemData } from '../src/index';

const cajado: ItemData = { id: 'a', nome: 'Cajado', slot: 'arma', raridade: 'comum', icone: '🪄', tag: 'mago', bonus: { magia: 10 } };

describe('calcularStats', () => {
  it('usa os atributos base da classe sem itens', () => {
    const s = calcularStats('guerreiro', {});
    expect(s.vida).toBe(CLASSES.guerreiro.base.vida);
    expect(s.forca).toBe(0);
  });
  it('soma bônus dos itens equipados', () => {
    const botas: ItemData = { id: 'b', nome: 'Botas', slot: 'botas', raridade: 'comum', icone: '👢', bonus: { velocidade: 20, vida: 5 } };
    const s = calcularStats('guerreiro', { botas });
    expect(s.velocidade).toBe(CLASSES.guerreiro.base.velocidade + 20);
    expect(s.vida).toBe(CLASSES.guerreiro.base.vida + 5);
  });
  it('aplica afinidade de +30% só na classe da tag', () => {
    expect(calcularStats('mago', { arma: cajado }).magia).toBeCloseTo(10 * (1 + AFINIDADE));
    expect(calcularStats('guerreiro', { arma: cajado }).magia).toBe(10);
  });
  it('limita a redução de recarga a 50%', () => {
    const anel: ItemData = { id: 'c', nome: 'Anel', slot: 'amuleto', raridade: 'lendario', icone: '💍', bonus: { recarga: 0.9 } };
    expect(calcularStats('ninja', { amuleto: anel }).recarga).toBe(0.5);
  });
});

describe('danoFinal', () => {
  it('escala com o atributo do tipo de dano', () => {
    const s = { ...calcularStats('mago', {}), magia: 50 };
    expect(danoFinal(10, s, 'magico', 0)).toBe(15);
    expect(danoFinal(10, s, 'fisico', 0)).toBe(10);
  });
  it('aplica redução e nunca é menor que 1', () => {
    const s = calcularStats('mago', {});
    expect(danoFinal(10, s, 'magico', 0.7)).toBe(3);
    expect(danoFinal(1, s, 'magico', 0.99)).toBe(1);
  });
});

describe('raridade e itens', () => {
  const pontos = { comum: 0, raro: 1, epico: 2, lendario: 3 } as const;
  const media = (fase: number) => {
    const rng = mulberry32(42);
    let t = 0;
    for (let i = 0; i < 2000; i++) t += pontos[raridadeSorteada(fase, rng)];
    return t / 2000;
  };
  it('raridade média melhora a cada fase', () => {
    expect(media(5)).toBeGreaterThan(media(3));
    expect(media(3)).toBeGreaterThan(media(1));
  });
  it('gerarItem respeita raridade mínima', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 200; i++) expect(['epico', 'lendario']).toContain(gerarItem(1, rng, 'epico').raridade);
  });
  it('itens de fases altas são mais fortes', () => {
    const r1 = mulberry32(1), r5 = mulberry32(1);
    expect(pontuacaoItem(gerarItem(5, r5, 'raro'), 'mago')).toBeGreaterThan(pontuacaoItem(gerarItem(1, r1, 'raro'), 'mago'));
  });
  it('épicos e lendários podem ter efeito especial, comuns não', () => {
    const rng = mulberry32(3);
    for (let i = 0; i < 200; i++) {
      const it = gerarItem(3, rng);
      if (it.raridade === 'comum' || it.raridade === 'raro') expect(it.especial).toBeUndefined();
      if (it.raridade === 'lendario') expect(it.especial).toBeDefined();
    }
  });
});
