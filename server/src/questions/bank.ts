import { readFileSync } from 'node:fs';
import { validarBanco, type Question } from '@rpg/shared';

export const CAMINHO_PERGUNTAS = new URL('../../../content/perguntas.json', import.meta.url);

export function carregarPerguntas(caminho: URL | string = CAMINHO_PERGUNTAS): Question[] {
  let dados: unknown;
  try {
    dados = JSON.parse(readFileSync(caminho, 'utf8'));
  } catch (e) {
    throw new Error(`Não consegui ler o arquivo de perguntas (${caminho}): ${(e as Error).message}`);
  }
  return validarBanco(dados);
}
