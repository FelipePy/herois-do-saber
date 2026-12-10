import { describe, it, expect } from 'vitest';
import { validarBanco, BaralhoPerguntas, mulberry32 } from '../src/index';
import type { Question } from '../src/index';

const q = (id: string, materia: Question['materia'], nivel: Question['nivel'] = 'facil'): Question =>
  ({ id, materia, nivel, enunciado: 'p?', alternativas: ['a', 'b', 'c'], correta: 0 });

describe('validarBanco', () => {
  it('aceita banco válido', () => {
    expect(validarBanco([q('1', 'matematica'), q('2', 'portugues')])).toHaveLength(2);
  });
  it('rejeita correta fora do intervalo citando o id', () => {
    expect(() => validarBanco([{ ...q('x9', 'matematica'), correta: 3 }])).toThrow(/x9/);
  });
  it('rejeita ids duplicados', () => {
    expect(() => validarBanco([q('1', 'matematica'), q('1', 'ingles')])).toThrow(/duplicad/);
  });
  it('rejeita menos de 3 ou mais de 4 alternativas', () => {
    expect(() => validarBanco([{ ...q('y', 'ingles'), alternativas: ['a', 'b'] }])).toThrow(/y/);
  });
  it('rejeita matéria ou nível desconhecidos', () => {
    expect(() => validarBanco([{ ...q('z', 'matematica'), nivel: 'x' as never }])).toThrow(/z/);
  });
});

describe('BaralhoPerguntas', () => {
  const banco = [
    ...[1, 2, 3].map(i => q('m' + i, 'matematica')),
    ...[1, 2, 3].map(i => q('p' + i, 'portugues')),
    q('d1', 'matematica', 'dificil'),
  ];
  it('só entrega perguntas do nível do jogador', () => {
    const b = new BaralhoPerguntas(banco, 'dificil', mulberry32(1));
    for (let i = 0; i < 5; i++) expect(b.proxima().id).toBe('d1');
  });
  it('não repete até esgotar o nível', () => {
    const b = new BaralhoPerguntas(banco, 'facil', mulberry32(1));
    const ids = new Set(Array.from({ length: 6 }, () => b.proxima().id));
    expect(ids.size).toBe(6);
  });
  it('alterna matérias', () => {
    const b = new BaralhoPerguntas(banco, 'facil', mulberry32(2));
    const m = Array.from({ length: 4 }, () => b.proxima().materia);
    expect(m[0]).not.toBe(m[1]);
    expect(m[1]).not.toBe(m[2]);
  });
});
