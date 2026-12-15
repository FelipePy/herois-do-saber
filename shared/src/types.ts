export type ClassId = 'mago' | 'guerreiro' | 'arqueiro' | 'druida' | 'ninja' | 'elementalista';
export type Slot = 'arma' | 'armadura' | 'amuleto' | 'botas';
export type Rarity = 'comum' | 'raro' | 'epico' | 'lendario';
export type Nivel = 'facil' | 'medio' | 'dificil';
export type Materia = 'matematica' | 'portugues' | 'ciencias' | 'geohist' | 'ingles';
export type Etapa = 'lobby' | 'fase' | 'loja' | 'arena' | 'podio' | 'castelo';
export type TipoDano = 'fisico' | 'magico';
export type StatusTipo = 'lento' | 'congelado' | 'preso';
export type BuffTipo = 'escudo' | 'invis' | 'urso' | 'clones';
export type EspecialId = 'multi' | 'refletir' | 'perfura' | 'roubaVida' | 'rapidez' | 'superForte';

export interface Stats {
  vida: number;
  forca: number;
  magia: number;
  /** pixels por segundo */
  velocidade: number;
  /** fração de redução de recarga (0..0.5) */
  recarga: number;
}

export interface ItemData {
  id: string;
  nome: string;
  slot: Slot;
  raridade: Rarity;
  icone: string;
  tag?: ClassId;
  bonus: Partial<Stats>;
  especial?: EspecialId;
}

export type PowerKind = 'projetil' | 'area' | 'dash' | 'buff' | 'cura' | 'muralha';

export interface PowerDef {
  nome: string;
  icone: string;
  /** segundos */
  recarga: number;
  kind: PowerKind;
  /** cor do efeito (hex) */
  cor: number;
  dano?: number;
  // projétil
  vel?: number;
  alcance?: number;
  raio?: number;
  qtd?: number;
  /** abertura total do leque em radianos */
  leque?: number;
  /** atravessa os inimigos */
  perfura?: boolean;
  /** raio de explosão ao acertar */
  explode?: number;
  // área
  duracao?: number;
  pulsos?: number;
  /** distância do centro da área à frente do jogador (0 = segue o jogador) */
  distancia?: number;
  status?: { tipo: StatusTipo; dur: number };
  /** elemento do poder: fogo derrete gelo e queima arbustos, gelo racha pedras */
  elemento?: 'fogo' | 'gelo';
  // investida
  dist?: number;
  invul?: number;
  empurra?: number;
  /** teleporte: atravessa obstáculos */
  teleporte?: boolean;
  /** quebra obstáculos destrutíveis pelo caminho */
  quebra?: boolean;
  // buff
  buff?: { tipo: BuffTipo; dur: number };
  /** fração da vida máxima */
  cura?: number;
}

export interface ClassDef {
  id: ClassId;
  nome: string;
  icone: string;
  /** nome base da animação no atlas de sprites (ex.: wizzard_m) */
  sprite: string;
  descricao: string;
  tipoDano: TipoDano;
  base: Stats;
  basico: PowerDef;
  poderes: [PowerDef, PowerDef, PowerDef];
}

export interface Question {
  id: string;
  materia: Materia;
  nivel: Nivel;
  enunciado: string;
  alternativas: string[];
  correta: number;
}

export type PublicQuestion = Omit<Question, 'correta'>;
