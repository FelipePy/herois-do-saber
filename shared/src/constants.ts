export const TICK_MS = 50;
export const PORTA = 2567;
export const MAX_JOGADORES = 12;
export const MIN_JOGADORES = 2;
/** Fases de exploração por partida (os temas são sorteados entre os 5 disponíveis). */
export const NUM_FASES = 3;
export const RAIO_JOGADOR = 22;
export const MOCHILA_MAX = 12;
export const CINTO_MAX = 3;
export const POCAO_CURA = 0.5;
export const POCAO_RECARGA = 2;
export const AFINIDADE = 0.3;
export const RESPAWN_S = 3;
export const RECONEXAO_S = 60;
export const PERGUNTA_TEMPO_S = 15;
export const PERGUNTA_INTERVALO_S = 5;
export const MOSTRA_RESPOSTA_S = 2;
export const ZONA_DANO_POR_S = 0.05;
export const BAUS_POR_FASE = 3;
/** segundos até um baú aberto reaparecer em outro lugar */
export const BAU_RESPAWN_S = 12;
/** dano causado para ganhar 1 carga de Superpoder */
export const SUPER_DANO_FASE = 150;
export const SUPER_DANO_ARENA = 70;
/** orbes de energia na arena */
export const ORBE_INTERVALO_S = 7;
export const ORBE_MAX = 3;
export const ORBE_CARGA = 1;
/** fração da vida do chefão que conta como "ajudou" */
export const CHEFE_AJUDA_MIN = 0.02;
export const PRECO = { pocao: 10, pergaminho: 25 } as const;
export const MAPA = { w: 2400, h: 1600 };
export const ARENA = { w: 1600, h: 1600 };

export interface Tempos {
  fase: number;
  loja: number;
  arenaZonaInicio: number;
  arenaZonaDuracao: number;
  podio: number;
  /** duração máxima da luta contra o chefão */
  chefe: number;
}
export const TEMPOS_NORMAL: Tempos = { fase: 100, loja: 30, arenaZonaInicio: 50, arenaZonaDuracao: 100, podio: 20, chefe: 75 };
export const TEMPOS_RAPIDO: Tempos = { fase: 20, loja: 10, arenaZonaInicio: 10, arenaZonaDuracao: 20, podio: 10, chefe: 25 };

export const CORES_JOGADOR = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ff6fb5', '#ffffff', '#34495e', '#a0522d', '#00e5ff'];
export const COR_RARIDADE = { comum: '#e8e8e8', raro: '#4aa3ff', epico: '#b05cff', lendario: '#ffc21a' } as const;
export const NOME_RARIDADE = { comum: 'Comum', raro: 'Raro', epico: 'Épico', lendario: 'Lendário' } as const;
export const PONTOS_RARIDADE = { comum: 1, raro: 2, epico: 4, lendario: 7 } as const;

/** Nível de poder da fase (1..5), usado para escalar monstros e itens com qualquer número de fases. */
export function nivelFase(fase: number, total = NUM_FASES): number {
  const f = Math.max(1, Math.min(total, fase));
  return total <= 1 ? 3 : 1 + ((f - 1) * 4) / (total - 1);
}

/** Opções que o adulto escolhe no telão antes de começar. */
export type ModoJogo = 'arena' | 'castelo';
export interface ConfigPartida {
  /** arena = fases + batalha final (2 a 12); castelo = aventura de plataforma (sozinho ou em grupo) */
  modo: ModoJogo;
  /** 1..5 */
  fases: number;
  /** segundos de exploração por fase */
  tempoFase: number;
  /** segundos máximos da luta contra o chefão */
  tempoChefe: number;
  /** multiplica a chance de monstros soltarem itens */
  chanceDrop: number;
  /** pesos de raridade dos itens na fase 1: comum, raro, épico, lendário (as fases seguintes puxam para cima) */
  raridade: [number, number, number, number];
  /** modo Castelo: habilidades que o time já tem desde o começo (pulo, dash, parede, pisao) */
  habilidadesIniciais: string[];
  /** modo Castelo: fases liberadas no mapa desde o começo (1 = só a primeira) */
  fasesLiberadas: number;
}
export const CONFIG_LIMITES = { fases: [1, 5], tempoFase: [30, 300], tempoChefe: [20, 180], chanceDrop: [0, 4], raridade: [0, 100] } as const;
export const RARIDADE_PADRAO: [number, number, number, number] = [60, 28, 10, 2];
export const PODIO_S = 20;
