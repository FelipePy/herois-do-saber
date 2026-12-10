export const TICK_MS = 50;
export const PORTA = 2567;
export const MAX_JOGADORES = 12;
export const MIN_JOGADORES = 2;
export const NUM_FASES = 5;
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
export const PRECO = { pocao: 10, pergaminho: 25 } as const;
export const MAPA = { w: 2400, h: 1600 };
export const ARENA = { w: 1600, h: 1600 };

export interface Tempos {
  fase: number;
  loja: number;
  arenaZonaInicio: number;
  arenaZonaDuracao: number;
  podio: number;
}
export const TEMPOS_NORMAL: Tempos = { fase: 150, loja: 30, arenaZonaInicio: 60, arenaZonaDuracao: 120, podio: 30 };
export const TEMPOS_RAPIDO: Tempos = { fase: 20, loja: 10, arenaZonaInicio: 10, arenaZonaDuracao: 20, podio: 10 };

export const CORES_JOGADOR = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ff6fb5', '#ffffff', '#34495e', '#a0522d', '#00e5ff'];
export const COR_RARIDADE = { comum: '#e8e8e8', raro: '#4aa3ff', epico: '#b05cff', lendario: '#ffc21a' } as const;
export const NOME_RARIDADE = { comum: 'Comum', raro: 'Raro', epico: 'Épico', lendario: 'Lendário' } as const;
export const PONTOS_RARIDADE = { comum: 1, raro: 2, epico: 4, lendario: 7 } as const;
