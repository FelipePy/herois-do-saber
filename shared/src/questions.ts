import { shuffle, type Rng } from './rng';
import type { Materia, Nivel, PublicQuestion, Question } from './types';

export const MATERIAS: Materia[] = ['matematica', 'portugues', 'ciencias', 'geohist', 'ingles'];
export const NIVEIS: Nivel[] = ['facil', 'medio', 'dificil'];
export const NOME_MATERIA: Record<Materia, string> = {
  matematica: 'Matemática', portugues: 'Português', ciencias: 'Ciências', geohist: 'Geografia e História', ingles: 'Inglês',
};
export const NOME_NIVEL: Record<Nivel, string> = { facil: 'Fácil (9–10)', medio: 'Médio (11–12)', dificil: 'Difícil (13–14)' };

export function validarBanco(dados: unknown): Question[] {
  if (!Array.isArray(dados)) throw new Error('perguntas.json deve ser uma lista');
  const ids = new Set<string>();
  dados.forEach((q: any, i) => {
    const id = q?.id ?? `#${i}`;
    const erro = (msg: string) => new Error(`Pergunta ${id}: ${msg}`);
    if (typeof q?.id !== 'string' || !q.id) throw erro('falta o campo "id"');
    if (ids.has(q.id)) throw erro('id duplicado');
    ids.add(q.id);
    if (!MATERIAS.includes(q.materia)) throw erro(`matéria inválida "${q.materia}"`);
    if (!NIVEIS.includes(q.nivel)) throw erro(`nível inválido "${q.nivel}"`);
    if (typeof q.enunciado !== 'string' || !q.enunciado.trim()) throw erro('enunciado vazio');
    if (!Array.isArray(q.alternativas) || q.alternativas.length < 3 || q.alternativas.length > 4) throw erro('precisa ter 3 ou 4 alternativas');
    if (q.alternativas.some((a: unknown) => typeof a !== 'string' || !a.trim())) throw erro('alternativa vazia');
    if (!Number.isInteger(q.correta) || q.correta < 0 || q.correta >= q.alternativas.length) throw erro('"correta" fora do intervalo');
  });
  return dados as Question[];
}

export function semResposta(q: Question): PublicQuestion {
  const { correta: _omit, ...pub } = q;
  return pub;
}

export class BaralhoPerguntas {
  private filas = new Map<Materia, Question[]>();
  private ordem: Materia[];
  private idx = 0;

  constructor(private banco: Question[], private nivel: Nivel, private rng: Rng) {
    this.ordem = shuffle(rng, MATERIAS.filter(m => banco.some(q => q.nivel === nivel && q.materia === m)));
    if (this.ordem.length === 0) throw new Error(`Nenhuma pergunta para o nível ${nivel}`);
  }

  private recarregar() {
    for (const m of this.ordem) {
      this.filas.set(m, shuffle(this.rng, this.banco.filter(q => q.nivel === this.nivel && q.materia === m)));
    }
  }

  proxima(): Question {
    if (this.ordem.every(m => (this.filas.get(m)?.length ?? 0) === 0)) this.recarregar();
    for (let tentativas = 0; tentativas < this.ordem.length; tentativas++) {
      const m = this.ordem[this.idx++ % this.ordem.length];
      const fila = this.filas.get(m);
      if (fila && fila.length) return fila.pop()!;
    }
    throw new Error('baralho vazio');
  }
}
