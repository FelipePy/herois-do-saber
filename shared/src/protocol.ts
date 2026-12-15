import type { ClassId, ItemData, Nivel, PublicQuestion, Slot } from './types';
import type { ConfigPartida } from './constants';

/** Mensagens do cliente para o servidor */
export const MSG = {
  perfil: 'perfil',
  mover: 'mover',
  poder: 'poder',
  pocao: 'pocao',
  pedirPergunta: 'pedirPergunta',
  responder: 'responder',
  fecharPergunta: 'fecharPergunta',
  equipar: 'equipar',
  descartar: 'descartar',
  comprar: 'comprar',
  admin: 'admin',
  atacar: 'atacar',
  equiparPoder: 'equiparPoder',
  esvaziar: 'esvaziar',
  autoEquipar: 'autoEquipar',
  voltarMenu: 'voltarMenu',
  plat: 'plat',
  iniciarCastelo: 'iniciarCastelo',
  // servidor → cliente
  pergunta: 'pergunta',
  resultado: 'resultado',
  inventario: 'inventario',
  aviso: 'aviso',
  fx: 'fx',
} as const;

export interface JoinOptions {
  nome?: string;
  classe?: ClassId;
  cor?: string;
  nivel?: Nivel;
  telao?: boolean;
  chave?: string;
}
export interface PerfilMsg { nome?: string; classe?: ClassId; cor?: string; nivel?: Nivel }
export interface MoverMsg { x: number; y: number }
/** Sem dx/dy = mira automática no inimigo mais próximo. `dist` é 0..1 do alcance da mira. */
export interface PoderMsg { slot: 0 | 1 | 2; dx?: number; dy?: number; dist?: number }
/** Ataque básico: enquanto `ativo`, atira na direção dx/dy (ou no inimigo mais próximo se não vier direção). */
export interface AtacarMsg { ativo: boolean; dx?: number; dy?: number }
/** Mensagens do modo Castelo (cliente → servidor). tx/ty em blocos. */
export type PlatMsg =
  | { t: 'pos'; x: number; y: number; a: string; d: number }
  | { t: 'golpe'; id: string }
  /** tipo: 'basico' (ataque normal à distância) ou 'magia' (clique direito, padrão) */
  | { t: 'tiro'; dx: number; dy: number; tipo?: 'basico' | 'magia' }
  | { t: 'ferido' }
  /** especial da classe; d = para onde está olhando (1 ou -1) */
  | { t: 'especial'; d: number }
  | { t: 'ultimate'; d: number }
  /** caiu na lava */
  | { t: 'lava' }
  | { t: 'pegar'; tx: number; ty: number }
  /** baú secreto (abre uma pergunta) */
  | { t: 'bau'; tx: number; ty: number }
  | { t: 'altar'; tx: number; ty: number }
  | { t: 'check'; tx: number; ty: number }
  /** em pé no botão: abre os portões da sala */
  | { t: 'botao'; tx: number; ty: number }
  /** encostou num portal 🌀 (descobre a fase secreta ou termina ela) */
  | { t: 'portal'; tx: number; ty: number }
  /** quebrar parede (x), cristal (k, com Dash) ou chão rachado (r, com Pisão) */
  | { t: 'quebrar'; tx: number; ty: number }
  /** loja do mapa */
  | { t: 'comprar'; item: string }
  /** mapa de fases: escolher a fase / voltar ao mapa (só quando não há telão) */
  | { t: 'fase'; n: number }
  | { t: 'mapa' };
/** Servidor → um cliente do modo Castelo */
export type PlatServMsg =
  | { t: 'ir'; x: number; y: number; fase: number }
  | { t: 'check'; tx: number; ty: number }
  /** ventania do chefão: empurra o herói (px/s) por `dur` segundos */
  | { t: 'vento'; vx: number; dur: number };
export interface EquiparPoderMsg { poderId: string; slot: 0 | 1 | 2 }
export interface ResponderMsg { alternativa: number }
export interface EquiparMsg { itemId: string }
export interface ComprarMsg { produto: 'pocao' | 'pergaminho' }
export interface AdminMsg {
  acao: 'iniciar' | 'pausar' | 'expulsar' | 'encerrar' | 'config' | 'menu' | 'fase' | 'mapa' | 'castelo' | 'podio' | 'bots';
  alvo?: string; config?: Partial<ConfigPartida>; fase?: number;
  /** acao 'castelo' (no mapa, durante a aventura): habilidades liberadas e fases liberadas */
  habilidades?: string[]; faseMax?: number;
  /** acao 'bots' (lobby da Arena): quantos bots adicionar; 0 = remove todos */
  qtd?: number;
}

export type OrigemPergunta = 'bau' | 'super' | 'pergaminho' | 'tesouro' | 'altar';
export interface PerguntaMsg extends PublicQuestion { tempo: number; origem: OrigemPergunta; podeFechar: boolean }
export interface ResultadoMsg { acertou: boolean; correta: number; recompensa: string }
export interface InventarioMsg { mochila: ItemData[]; equip: Partial<Record<Slot, ItemData | null>>; grimorio: string[] }
export interface AvisoMsg { texto: string; tipo?: 'info' | 'bom' | 'ruim' }
export type FxMsg =
  /** número de dano/cura; `alvo` = monstro atingido e `por` = quem bateu (para os efeitos de impacto) */
  | { t: 'dano'; x: number; y: number; v: number; cura?: boolean; alvo?: string; por?: string }
  | { t: 'explosao'; x: number; y: number; r: number; cor: number }
  | { t: 'cura'; x: number; y: number; r: number }
  | { t: 'poder'; x: number; y: number; icone: string; cor: number }
  | { t: 'dash'; x1: number; y1: number; x2: number; y2: number; cor: number }
  | { t: 'queda'; x: number; y: number }
  | { t: 'levelup'; x: number; y: number; texto: string }
  | { t: 'teleporte'; x1: number; y1: number; x2: number; y2: number; cor: number }
  /** obstáculo atingido (balança) */
  | { t: 'obst'; id: string; x: number; y: number }
  /** obstáculo destruído */
  | { t: 'quebra'; x: number; y: number; tipo: string }
  | { t: 'bau'; x: number; y: number }
  | { t: 'moedas'; x: number; y: number; v: number }
  | { t: 'orbe'; x: number; y: number }
  /** golpe forte do chefão (onda de choque) */
  | { t: 'pancada'; x: number; y: number; r: number; cor: number }
  /** aviso de ataque do chefão: círculo (r) ou coluna (h = altura, para baixo) que pisca antes do golpe */
  | { t: 'alerta'; x: number; y: number; r: number; h?: number; cor: number; dur: number }
  /** texto grande no meio da tela de todos */
  | { t: 'banner'; texto: string; sub?: string };
