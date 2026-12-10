import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validarBanco, MATERIAS, NIVEIS } from '../src/index';

describe('content/perguntas.json', () => {
  const banco = validarBanco(JSON.parse(readFileSync(new URL('../../content/perguntas.json', import.meta.url), 'utf8')));
  it('tem pelo menos 8 perguntas por matéria em cada nível', () => {
    for (const m of MATERIAS) for (const n of NIVEIS) {
      expect(banco.filter(q => q.materia === m && q.nivel === n).length, `${m}/${n}`).toBeGreaterThanOrEqual(8);
    }
  });
  it('não tem alternativas repetidas numa mesma pergunta', () => {
    for (const q of banco) expect(new Set(q.alternativas).size, q.id).toBe(q.alternativas.length);
  });
});
