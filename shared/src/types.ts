export type ClassId = 'mago' | 'guerreiro' | 'arqueiro' | 'druida' | 'ninja' | 'elementalista';
export type Slot = 'arma' | 'armadura' | 'amuleto' | 'botas';
export type Rarity = 'comum' | 'raro' | 'epico' | 'lendario';
export type Nivel = 'facil' | 'medio' | 'dificil';
export type Materia = 'matematica' | 'portugues' | 'ciencias' | 'geohist' | 'ingles';
export type Etapa = 'lobby' | 'fase' | 'loja' | 'arena' | 'podio';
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
  /** raio de explosão ao acertar */
  explode?: number;
  // área
  duracao?: number;
  pulsos?: number;
  /** distância do centro da área à frente do jogador (0 = segue o jogador) */
  distancia?: number;
  status?: { tipo: StatusTipo; dur: number };
  // investida
  dist?: number;
  invul?: number;
  empurra?: number;
  // buff
  buff?: { tipo: BuffTipo; dur: number };
  /** fração da vida máxima */
  cura?: number;
}

export interface ClassDef {
  id: ClassId;
  nome: string;
  icone: string;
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
