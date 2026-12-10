import type { ClassId, ItemData, Nivel, PublicQuestion, Slot } from './types';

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
export interface PoderMsg { slot: 0 | 1 | 2 }
export interface ResponderMsg { alternativa: number }
export interface EquiparMsg { itemId: string }
export interface ComprarMsg { produto: 'pocao' | 'pergaminho' }
export interface AdminMsg { acao: 'iniciar' | 'pausar' | 'expulsar' | 'encerrar'; alvo?: string }

export type OrigemPergunta = 'bau' | 'super' | 'pergaminho';
export interface PerguntaMsg extends PublicQuestion { tempo: number; origem: OrigemPergunta; podeFechar: boolean }
export interface ResultadoMsg { acertou: boolean; correta: number; recompensa: string }
export interface InventarioMsg { mochila: ItemData[]; equip: Partial<Record<Slot, ItemData | null>> }
export interface AvisoMsg { texto: string; tipo?: 'info' | 'bom' | 'ruim' }
export type FxMsg =
  | { t: 'dano'; x: number; y: number; v: number; cura?: boolean }
  | { t: 'explosao'; x: number; y: number; r: number; cor: number }
  | { t: 'cura'; x: number; y: number; r: number }
  | { t: 'poder'; x: number; y: number; icone: string; cor: number }
  | { t: 'dash'; x1: number; y1: number; x2: number; y2: number; cor: number }
  | { t: 'queda'; x: number; y: number }
  | { t: 'levelup'; x: number; y: number; texto: string };
